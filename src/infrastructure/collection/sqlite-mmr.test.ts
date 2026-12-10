import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { freezeMmrRatings, type MmrSkill } from "../../domain/mayhem-mmr";
import { MMR_PLAYERS_SQL, applySeasonMmr, readMmrRatings } from "./sqlite-mmr";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function insertGame(db: DatabaseSync, id: number, patch: string, blueWon: boolean, platform = "KR", count = 10) {
  db.prepare("INSERT INTO matches VALUES(?,?,?,?)").run(platform, id, patch, patch);
  const add = db.prepare("INSERT INTO players(platform,game_id,participant,team,champion,win,account_ref) VALUES(?,?,?,?,?,?,?)");
  for (let seat = count; seat > 0; seat--) {
    const blue = seat <= 5;
    add.run(platform, id, seat, blue ? 100 : 200, seat, Number(blue === blueWon), `ref-${seat}`);
  }
}

describe.skipIf(!sqlite)("readonly MMR replay on the SQLite collection", () => {
  it("uses the ordered KR primary-key scan across patches and skips unrateable games atomically", () => {
    const dir = mkdtempSync(join(tmpdir(), "pengu-mmr-"));
    const file = join(dir, "collector.sqlite");
    try {
      new SqliteCollectionStore(file).close();
      const writer = new sqlite!.DatabaseSync(file);
      try {
        insertGame(writer, 20, "16.2", false); // Deliberately inserted before the earlier blue win.
        insertGame(writer, 10, "16.1", true);
        insertGame(writer, 10, "16.1", false, "NA");
        insertGame(writer, 11, "16.1", false);
        writer.exec("UPDATE players SET account_ref=NULL WHERE game_id=11 AND participant=10");
        insertGame(writer, 12, "16.1", false);
        writer.exec("UPDATE players SET account_ref='ref-1' WHERE game_id=12 AND participant=10");
        insertGame(writer, 13, "16.1", true, "KR", 9);
        insertGame(writer, 14, "16.1", true, "KR", 100);
        insertGame(writer, 15, "16.1", true);
        writer.exec("UPDATE players SET win=1 WHERE game_id=15 AND participant=10");
      } finally { writer.close(); }

      const db = new sqlite!.DatabaseSync(file, { readOnly: true });
      try {
        const plan = db.prepare(`EXPLAIN QUERY PLAN ${MMR_PLAYERS_SQL}`).all("KR").map(row => row.detail).join("\n");
        expect(plan).toMatch(/SEARCH players USING PRIMARY KEY/i);
        expect(plan).not.toMatch(/TEMP B-TREE/i);
        const actual = readMmrRatings(db);
        expect(actual.size).toBe(10);
        for (let seat = 1; seat <= 10; seat++) {
          expect(actual.get(`ref-${seat}`)).toEqual({ score: seat <= 5 ? 1461 : 1539, games: 2, wins: 1 });
        }
        expect(readMmrRatings(db)).toEqual(actual);
      } finally { db.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("returns no invented identities for an existing pre-account_ref database", () => {
    const db = new sqlite!.DatabaseSync(":memory:");
    try {
      db.exec(`CREATE TABLE players(platform TEXT, game_id INTEGER, participant INTEGER, team INTEGER, win INTEGER);
        INSERT INTO players VALUES('KR',1,1,100,1); PRAGMA query_only=ON`);
      expect(readMmrRatings(db)).toEqual(new Map());
      expect(db.prepare("PRAGMA table_info(players)").all().map(row => row.name)).not.toContain("account_ref");
    } finally { db.close(); }
  });

  it("applies later season games onto saved skills to match a full reread", () => {
    const db = new sqlite!.DatabaseSync(":memory:");
    try {
      db.exec(`CREATE TABLE matches(platform,game_id,patch,PRIMARY KEY(platform, game_id));
        CREATE TABLE players(platform,game_id,participant,team,champion,win,account_ref)`);
      const add = (id: number, blueWon: boolean) => {
        db.prepare("INSERT INTO matches VALUES(?,?,?)").run("KR", id, "16.21");
        for (let i = 0; i < 10; i++) db.prepare("INSERT INTO players VALUES(?,?,?,?,?,?,?)")
          .run("KR", id, i + 1, i < 5 ? 100 : 200, i + 1, Number((i < 5) === blueWon), `ref${i}`);
      };
      add(10, true);
      const skills = new Map<string, MmrSkill>();
      const { lastGameId, applied } = applySeasonMmr(db, 3, skills, 0, new Map());
      expect({ lastGameId, applied }).toEqual({ lastGameId: 10, applied: 1 });
      add(20, false);
      const continued = new Map([...skills].map(([ref, skill]) => [ref, { ...skill }]));
      expect(applySeasonMmr(db, 3, continued, lastGameId, new Map())).toEqual({ lastGameId: 20, applied: 1 });
      expect(freezeMmrRatings(continued)).toEqual(readMmrRatings(db, 3));
    } finally { db.close(); }
  });
});
