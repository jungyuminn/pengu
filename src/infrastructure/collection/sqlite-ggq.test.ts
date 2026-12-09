import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { accountRef } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function gqMatch(id: number, accounts: string[], version = "16.23.1") {
  return {
    gameId: id, gameVersion: version, platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: 1 + i, win: i < 5,
      puuid: accounts[i] ?? `x${i}`, riotIdGameName: `N${i}`, riotIdTagline: "KR1",
      items: [3006, 3078, 0, 0, 0, 0, 3340],
      playerAugments: [12, 0, 13, 0, 0, 0],
      summonerSpells: [4, 32],
    })),
  };
}

describe.skipIf(!sqlite)("GGQ queue", () => {
  it("opens an existing database without taking a write lock", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-ro-"));
    const file = path.join(dir, "data.sqlite");
    const store = new SqliteCollectionStore(file);
    try {
      store.start("chain", "", accountRef("seed"));
      store.close();
      const read = new SqliteCollectionStore(file, { migrate: false, releaseClaims: false, readOnly: true });
      try {
        expect(read.latestPatch()).toBeNull();
      } finally {
        read.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("seeds from peers, pages, then marks the account done", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.rememberPeers([[accountRef("a"), "a-puuid"]]);
      store.seedGqFromPeers();
      expect(store.takeGqJob()).toEqual({ puuid: "a-puuid", page: 1 });
      expect(store.takeGqJob()).toBeNull();
      store.completeGqJob("a-puuid", 2);
      expect(store.takeGqJob()).toEqual({ puuid: "a-puuid", page: 2 });
      store.completeGqJob("a-puuid", null);
      expect(store.takeGqJob()).toBeNull();
      expect(store.hasGqPending()).toBe(false);
      store.seedGq(["b-puuid"]);
      expect(store.takeGqJob()).toEqual({ puuid: "b-puuid", page: 1 });
      store.releaseGqClaims();
      expect(store.takeGqJob()).toEqual({ puuid: "b-puuid", page: 1 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("continues a deeper page before more first pages", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-deep-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["aaa-first", "zzz-deep"]);
      expect(store.takeGqJob()).toEqual({ puuid: "aaa-first", page: 1 });
      store.completeGqJob("aaa-first", 2);
      expect(store.takeGqJob()).toEqual({ puuid: "aaa-first", page: 2 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not rewrite the same teammate twice on one page", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-dedup-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["same", "same", "other"]);
      const taken = [store.takeGqJob()?.puuid, store.takeGqJob()?.puuid].sort();
      expect(taken).toEqual(["other", "same"]);
      expect(store.takeGqJob()).toBeNull();
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("takes newly found accounts before the old first-page backlog", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-seq-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["aaa-old"]);
      const t = Date.now();
      while (Date.now() <= t) { /* seq must increase */ }
      store.seedGqHot(["zzz-new"]);
      expect(store.takeGqJob()).toEqual({ puuid: "zzz-new", page: 1 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("takes GGQ-seen accounts before cold LCU seeds", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-hot-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGq(["aaa-cold"]);
      store.seedGqHot(["zzz-hot"]);
      expect(store.takeGqJob()).toEqual({ puuid: "zzz-hot", page: 1 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not reopen a finished account when they appear again", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-reopen-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["done-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "done-player", page: 1 });
      store.completeGqJob("done-player", null);
      store.seedGqHot(["deep-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "deep-player", page: 1 });
      store.completeGqJob("deep-player", 4);
      store.seedGqHot(["done-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "deep-player", page: 4 });
      expect(store.takeGqJob()).toBeNull();
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rewinds waiting and finished rows to page 1 and leaves in-flight jobs", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-front-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["aaa-done", "mmm-wait", "zzz-flight"]);
      expect(store.takeGqJob()).toEqual({ puuid: "aaa-done", page: 1 });
      store.completeGqJob("aaa-done", null);
      expect(store.takeGqJob()).toEqual({ puuid: "mmm-wait", page: 1 });
      expect(store.takeGqJob()).toEqual({ puuid: "zzz-flight", page: 1 });
      store.completeGqJob("mmm-wait", 6);
      expect(store.resetGqFront()).toBe(2);
      expect(store.takeGqJob()).toEqual({ puuid: "aaa-done", page: 1 });
      expect(store.takeGqJob()).toEqual({ puuid: "mmm-wait", page: 1 });
      expect(store.takeGqJob()).toBeNull();
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("puts current-patch players ahead of a rewind backlog and leaves finished accounts closed", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-patch-hot-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.rememberPeers([[accountRef("seed"), "seed"], [accountRef("played"), "played"]]);
      store.ingestGqPage([gqMatch(100, ["seed", "played", "b", "c", "d", "e", "f", "g", "h", "i"], "16.24.1")]);
      store.seedGqHot(["aaa-backlog"]);
      store.resetGqFront();
      const t = Date.now();
      while (Date.now() <= t) { /* seq must increase */ }
      expect(store.takeGqJob()?.puuid).toBe("aaa-backlog");
      store.releaseGqClaims();
      store.seedGqHotFromPatch("16.24");
      const first = store.takeGqJob();
      expect(first?.page).toBe(1);
      expect(first?.puuid).not.toBe("aaa-backlog");
      if (first) store.completeGqJob(first.puuid, null);
      for (;;) {
        const job = store.takeGqJob();
        if (!job || job.puuid === "aaa-backlog") {
          if (job) store.releaseGqJob(job.puuid);
          break;
        }
        store.completeGqJob(job.puuid, null);
      }
      store.seedGqHotFromPatch("16.24");
      expect(store.takeGqJob()?.puuid).toBe("aaa-backlog");
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("parks an empty job behind a newly seen account", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-park-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["wait"]);
      expect(store.takeGqJob()).toEqual({ puuid: "wait", page: 1 });
      expect(store.gqParkEmpty()).toBe(false);
      store.resetGqFront();
      expect(store.gqParkEmpty()).toBe(true);
      store.parkGqJob("wait");
      const t = Date.now();
      while (Date.now() <= t) { /* seq must increase */ }
      store.seedGqHot(["fresh"]);
      expect(store.takeGqJob()).toEqual({ puuid: "fresh", page: 1 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
