import { describe, expect, it } from "vitest";
import { COLLECTION_PLATFORM } from "../../domain/collection-match";
import { queueListedGames, SAVED_MATCH_SQL } from "./sqlite-history-page";
import { SqliteCollectionStore } from "./sqlite-store";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

describe.skipIf(!sqlite)("saved match lookup on the collector schema", () => {
  it("uses both primary-key columns and preserves mixed page yield and repeated IDs", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "pengu-page-"));
    const file = path.join(dir, "test.sqlite");
    try {
      new SqliteCollectionStore(file).close();
      const db = new sqlite!.DatabaseSync(file);
      try {
        const plan = db.prepare(`EXPLAIN QUERY PLAN ${SAVED_MATCH_SQL}`).all(COLLECTION_PLATFORM, 2);
        expect(plan[0]?.detail).toMatch(/SEARCH matches USING PRIMARY KEY \(platform=\? AND game_id=\?\)/i);
        db.exec("INSERT INTO matches VALUES ('KR',1,'16.23','16.23'),('NA',2,'16.23','16.23')");
        const jobs = new Set<number>([4]);
        const result = queueListedGames(db, COLLECTION_PLATFORM, {
          gameIds: [1, 2, 2, 3, 4], patches: { 1:"16.23", 2:"16.23", 3:"16.22" }, nextPage: null,
        }, "16.23", id => {
          if (jobs.has(id)) return false;
          jobs.add(id);
          return true;
        });
        expect(result).toEqual({ repeated: 3, fresh: 1, live: 3 });
        expect([...jobs]).toEqual([4, 2]);
      } finally { db.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
