import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ingestMatchSample } from "../../application/ingest-match-sample";
import { ggqSample } from "./ggq-sample";
import { accountRef, lcuSample } from "./lcu-sample";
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

  it("parks extra-page jobs without touching the live queue", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-park-deep-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      const older = lcuSample({
        platformId: "KR", queueId: 2400, gameMode: "KIWI", gameId: 10, gameVersion: "16.22.1",
        participants: Array.from({ length: 10 }, (_, i) => ({
          participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1,
          stats: { win: i < 5, playerAugment1: 0 },
        })),
        participantIdentities: Array.from({ length: 10 }, (_, i) => ({
          participantId: i + 1,
          player: { puuid: `lcu-${i}`, gameName: `N${i}`, tagLine: "KR1" },
        })),
      }).sample;
      expect(ingestMatchSample(store, older)).toBe("added");
      expect(ingestMatchSample(store, {
        ...older,
        players: older.players.map((player, i) => ({ ...player, account: accountRef(`ggq-${i}`) })),
      })).toBe("duplicate");
      store.seedGqHot(["live-now"]);
      store.seedGq(["ggq-0"]);
      expect(store.seedLinkedGqHistory()).toBe(1);
      expect(store.parkGqDeepJobs()).toBe(1);
      expect(store.takeGqDeepJob()).toBeNull();
      expect(store.takeGqJob()).toEqual({ puuid: "live-now", page: 1 });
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

  it("does not enqueue GGQ jobs from LCU peer names", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-no-lcu-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.rememberPeers([[accountRef("a"), "a-puuid"]]);
      expect(store.takeGqJob()).toBeNull();
      store.seedGqFromPeers();
      expect(store.takeGqJob()).toEqual({ puuid: "a-puuid", page: 1 });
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

  it("reopens a finished account at page 1 without touching an in-flight job", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-reopen-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["done-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "done-player", page: 1 });
      store.completeGqJob("done-player", 3);
      expect(store.takeGqJob()).toEqual({ puuid: "done-player", page: 3 });
      store.completeGqJob("done-player", null);
      store.seedGqHot(["claimed-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "claimed-player", page: 1 });
      store.seedGqHot(["done-player", "claimed-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "done-player", page: 1 });
      expect(store.takeGqJob()).toBeNull();
      store.completeGqJob("claimed-player", 2);
      expect(store.takeGqJob()).toEqual({ puuid: "claimed-player", page: 2 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reopens finished teammates from a newly saved match, not a duplicate", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-reopen-ingest-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["done-player"]);
      expect(store.takeGqJob()).toEqual({ puuid: "done-player", page: 1 });
      store.completeGqJob("done-player", null);
      store.ingestGqPage([gqMatch(100, ["done-player", "b", "c", "d", "e", "f", "g", "h", "i", "j"], "16.24.1")]);
      const opened: string[] = [];
      for (;;) {
        const job = store.takeGqJob();
        if (!job) break;
        opened.push(job.puuid);
        store.completeGqJob(job.puuid, null);
      }
      expect(opened).toContain("done-player");
      store.ingestGqPage([gqMatch(100, ["done-player", "b", "c", "d", "e", "f", "g", "h", "i", "j"], "16.24.1")]);
      const rest: string[] = [];
      for (;;) {
        const job = store.takeGqJob();
        if (!job) break;
        rest.push(job.puuid);
        store.completeGqJob(job.puuid, null);
      }
      expect(rest).not.toContain("done-player");
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not restock current-patch players when a hot job is waiting", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-patch-hot-skip-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.ingestGqPage([gqMatch(100, ["seed", "played", "b", "c", "d", "e", "f", "g", "h", "i"], "16.24.1")]);
      store.seedGqHot(["aaa-wait"]);
      const t = Date.now();
      while (Date.now() <= t) { /* seq must increase */ }
      store.seedGqHotFromPatch("16.24");
      expect(store.takeGqJob()?.puuid).toBe("aaa-wait");
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("seeds only the latest current-patch game when the hot queue is empty", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-ggq-patch-one-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      const older = ggqSample(gqMatch(50, ["old", "b", "c", "d", "e", "f", "g", "h", "i", "j"], "16.24.1"));
      const newest = ggqSample(gqMatch(100, ["fresh", "b", "c", "d", "e", "f", "g", "h", "i", "j"], "16.24.1"));
      store.addMatch(older.sample, "16.24");
      store.addMatch(newest.sample, "16.24");
      store.rememberPeers([...older.peers, ...newest.peers]);
      store.seedGq(["old", "fresh"]);
      store.seedGqHotFromPatch("16.24");
      const hot: string[] = [];
      for (let i = 0; i < 10; i += 1) {
        const job = store.takeGqJob();
        if (job) hot.push(job.puuid);
      }
      expect(hot).toContain("fresh");
      expect(hot).not.toContain("old");
      expect(store.takeGqJob()?.puuid).toBe("old");
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
