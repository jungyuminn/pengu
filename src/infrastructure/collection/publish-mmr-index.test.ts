import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findMmr, type MmrIndex } from "../../../site/src/mmr-data";
import { normalizeRiotId } from "../../../site/src/mmr";
import { afterEach, vi } from "vitest";
import { publishMmrIndex } from "./publish-mmr-index";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
afterEach(() => vi.unstubAllGlobals());

describe.skipIf(!sqlite)("published MMR: database to site lookup", () => {
  it("publishes only name lookup shards and finds the newest owner of a normalized ID", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pengu-mmr-publish-"));
    const db = new sqlite!.DatabaseSync(":memory:");
    const id = 8488755064;
    try {
      db.exec(`CREATE TABLE matches(platform,game_id,patch,PRIMARY KEY(platform, game_id));
        CREATE TABLE players(platform,game_id,participant,team,champion,win,account_ref);
        CREATE TABLE mmr_aliases(account_ref,game_name,tag_line,game_id,profile_icon)`);
      db.prepare("INSERT INTO matches VALUES(?,?,?)").run("KR", id, "16.21");
      db.prepare("INSERT INTO matches VALUES(?,?,?)").run("KR", id - 10, "16.20");
      for (let i = 0; i < 10; i++) db.prepare("INSERT INTO players VALUES(?,?,?,?,?,?,?)")
        .run("KR", id, i + 1, i < 5 ? 100 : 200, i + 1, Number(i < 5), `ref${i}`);
      db.prepare("INSERT INTO players SELECT platform,?,participant,team,champion,1-win,account_ref FROM players").run(id-10);
      const add = db.prepare("INSERT INTO mmr_aliases(account_ref,game_name,tag_line,game_id,profile_icon) VALUES(?,?,?,?,?)");
      add.run("ref5", "펭 구", "Kr1", id - 4, null);
      add.run("ref0", "펭구", "KR1", id, 29);
      const privateDir = join(dir, "test-private");
      mkdirSync(join(dir, "s3"));
      const live = join(dir, "s3", "index.json");
      writeFileSync(live, '{"generation":"prior"}');
      const index = publishMmrIndex(db, dir, undefined, privateDir);
      expect(JSON.parse(readFileSync(live, "utf8")).generation).toBe("prior");
      expect(index).toMatchObject({ season: 3, ratedPlayers: 10, games: 1, players: 1 });
      expect(index).not.toHaveProperty("gameFiles");
      expect(index.apex).toEqual({
        challenger: expect.any(Number), grandmaster: expect.any(Number),
      });
      const release = join(dir, "releases", index.generation);
      const board = JSON.parse(readFileSync(join(release, "s3", "challenger.json"), "utf8"));
      expect(board).toHaveLength(10);
      expect(board[0]).toMatchObject({ rank: 1, id: "펭구#kr1", icon: 29 });
      expect(JSON.stringify(board)).not.toMatch(/ref\d/);
      vi.stubGlobal("fetch", (url: string) => {
        const [season, generation, filename] = url.slice("/mmr-data/".length).split("/");
        expect(generation).toBe(index.generation);
        return new Response(readFileSync(join(release, season, filename)));
      });
      const name = normalizeRiotId("펭 구＃kr1")!;
      const found = await findMmr(index as MmrIndex, name);
      expect(found).toMatchObject({ games: 1, wins: 1, profileIconId: 29 });
      const key = createHash("sha256").update(name).digest("hex");
      const shard = readFileSync(join(release,"s3",`${key.slice(0, 2)}.json`), "utf8");
      expect(shard).not.toMatch(/ref0|펭구/);
      expect(readdirSync(join(release, "s3")).sort()).toEqual(
        [`${key.slice(0, 2)}.json`, "challenger.json", "index.json"].sort(),
      );
      const s2 = JSON.parse(readFileSync(join(release, "s2", "index.json"), "utf8"));
      await expect(findMmr(s2, name)).resolves.toMatchObject({ games: 1, wins: 0 });
      // An account without a stored Riot ID is still resolvable in both seasons.
      const lookup = new sqlite!.DatabaseSync(join(privateDir, `${index.generation}.sqlite`), { readOnly: true });
      try {
        expect(lookup.prepare("SELECT season,games,wins FROM ratings WHERE account_ref=? ORDER BY season").all("ref6"))
          .toEqual([{ season: 2, games: 1, wins: 1 }, { season: 3, games: 1, wins: 0 }]);
      } finally { lookup.close(); }
      db.exec("DELETE FROM players");
      expect(() => publishMmrIndex(db, dir, undefined, privateDir, { rebuildAfterMs: 0 })).toThrow();
      expect(JSON.parse(readFileSync(join(dir,"staged.json"),"utf8")).generation).toBe(index.generation);
      expect(JSON.parse(readFileSync(live, "utf8")).generation).toBe("prior");
    } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
  });

  it("copies the previous release and patches only accounts in new games", () => {
    const dir = mkdtempSync(join(tmpdir(), "pengu-mmr-patch-"));
    const db = new sqlite!.DatabaseSync(":memory:");
    const id = 8488755064;
    try {
      db.exec(`CREATE TABLE matches(platform,game_id,patch,PRIMARY KEY(platform, game_id));
        CREATE TABLE players(platform,game_id,participant,team,champion,win,account_ref);
        CREATE TABLE mmr_aliases(account_ref,game_name,tag_line,game_id)`);
      const addGame = (gameId: number, blueWon: boolean) => {
        db.prepare("INSERT INTO matches VALUES(?,?,?)").run("KR", gameId, "16.21");
        for (let i = 0; i < 10; i++) db.prepare("INSERT INTO players VALUES(?,?,?,?,?,?,?)")
          .run("KR", gameId, i + 1, i < 5 ? 100 : 200, i + 1, Number((i < 5) === blueWon), `ref${i}`);
      };
      addGame(id, true);
      db.prepare("INSERT INTO mmr_aliases VALUES(?,?,?,?)").run("ref0", "펭구", "KR1", id);
      const privateDir = join(dir, "test-private");
      const first = publishMmrIndex(db, dir, undefined, privateDir);
      expect(first).toMatchObject({ season: 3, ratedPlayers: 10, games: 1, players: 1 });
      addGame(id + 1, true);
      const second = publishMmrIndex(db, dir, undefined, privateDir, { now: Date.now() + 1_000 });
      expect(second.generation).not.toBe(first.generation);
      expect(second).toMatchObject({ season: 3, ratedPlayers: 10, games: 2, players: 1 });
      const release = join(dir, "releases", second.generation);
      expect(JSON.parse(readFileSync(join(release, "s3", "index.json"), "utf8")).games).toBe(2);
      const lookup = new sqlite!.DatabaseSync(join(privateDir, `${second.generation}.sqlite`), { readOnly: true });
      try {
        expect(lookup.prepare("SELECT games, wins FROM ratings WHERE account_ref=? AND season=3").get("ref0"))
          .toEqual({ games: 2, wins: 2 });
      } finally { lookup.close(); }
    } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
  });
});
