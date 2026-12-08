import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { accountRef } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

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
});
