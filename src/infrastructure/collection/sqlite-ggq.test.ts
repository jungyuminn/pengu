import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { accountRef } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

describe.skipIf(!sqlite)("GGQ queue", () => {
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
});
