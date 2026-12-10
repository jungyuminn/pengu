import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { ratingFromSkill, type MmrSkill } from "../../domain/mayhem-mmr";
import type { MayhemSeason } from "../../domain/mayhem-seasons";

export interface MmrCheckpointMeta {
  lastGameId: number;
  rebuiltAt: number;
}

const SCHEMA = `PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=15000;
CREATE TABLE IF NOT EXISTS skills(
  account_ref TEXT NOT NULL,
  season INTEGER NOT NULL,
  mu REAL NOT NULL,
  variance REAL NOT NULL,
  games INTEGER NOT NULL,
  wins INTEGER NOT NULL,
  PRIMARY KEY(account_ref, season)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS watermarks(
  season INTEGER PRIMARY KEY,
  last_game_id INTEGER NOT NULL,
  rebuilt_at INTEGER NOT NULL
);`;

export class MmrCheckpoint {
  private readonly db: DatabaseSync;

  constructor(file: string, sqlite = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite")) {
    mkdirSync(dirname(file), { recursive: true });
    this.db = new sqlite.DatabaseSync(file);
    this.db.exec(SCHEMA);
  }

  close(): void {
    this.db.close();
  }

  begin(): void {
    this.db.exec("BEGIN");
  }

  commit(): void {
    this.db.exec("COMMIT");
  }

  rollback(): void {
    if (this.db.isTransaction) this.db.exec("ROLLBACK");
  }

  meta(season: MayhemSeason): MmrCheckpointMeta | null {
    const row = this.db.prepare("SELECT last_game_id AS lastGameId, rebuilt_at AS rebuiltAt FROM watermarks WHERE season=?").get(season);
    return row ? { lastGameId: Number(row.lastGameId), rebuiltAt: Number(row.rebuiltAt) } : null;
  }

  readSkills(season: MayhemSeason, refs: readonly string[]): Map<string, MmrSkill> {
    const skills = new Map<string, MmrSkill>();
    if (!refs.length) return skills;
    const stmt = this.db.prepare(
      "SELECT account_ref AS ref, mu, variance, games, wins FROM skills WHERE season=? AND account_ref=?",
    );
    for (const ref of refs) {
      const row = stmt.get(season, ref);
      if (row) {
        skills.set(String(row.ref), {
          mu: Number(row.mu),
          variance: Number(row.variance),
          games: Number(row.games),
          wins: Number(row.wins),
        });
      }
    }
    return skills;
  }

  loadSkills(season: MayhemSeason): Map<string, MmrSkill> {
    const skills = new Map<string, MmrSkill>();
    for (const row of this.db.prepare(
      "SELECT account_ref AS ref, mu, variance, games, wins FROM skills WHERE season=?",
    ).iterate(season)) {
      skills.set(String(row.ref), {
        mu: Number(row.mu),
        variance: Number(row.variance),
        games: Number(row.games),
        wins: Number(row.wins),
      });
    }
    return skills;
  }

  replaceSeason(season: MayhemSeason, skills: Map<string, MmrSkill>, lastGameId: number, rebuiltAt: number): void {
    this.db.prepare("DELETE FROM skills WHERE season=?").run(season);
    const insert = this.db.prepare("INSERT INTO skills(account_ref,season,mu,variance,games,wins) VALUES(?,?,?,?,?,?)");
    for (const [ref, skill] of skills) {
      insert.run(ref, season, skill.mu, skill.variance, skill.games, skill.wins);
    }
    this.db.prepare("INSERT INTO watermarks(season,last_game_id,rebuilt_at) VALUES(?,?,?) ON CONFLICT(season) DO UPDATE SET last_game_id=excluded.last_game_id, rebuilt_at=excluded.rebuilt_at")
      .run(season, lastGameId, rebuiltAt);
  }

  upsertSkills(season: MayhemSeason, skills: Map<string, MmrSkill>, lastGameId: number): void {
    const upsert = this.db.prepare(
      `INSERT INTO skills(account_ref,season,mu,variance,games,wins) VALUES(?,?,?,?,?,?)
       ON CONFLICT(account_ref, season) DO UPDATE SET
         mu=excluded.mu, variance=excluded.variance, games=excluded.games, wins=excluded.wins`,
    );
    for (const [ref, skill] of skills) {
      upsert.run(ref, season, skill.mu, skill.variance, skill.games, skill.wins);
    }
    this.db.prepare("UPDATE watermarks SET last_game_id=? WHERE season=?").run(lastGameId, season);
  }

  topLadder(season: MayhemSeason, limit: number) {
    const ranked: Array<{ ref: string; score: number; games: number; wins: number }> = [];
    for (const row of this.db.prepare(
      `SELECT account_ref AS ref, mu, games, wins FROM skills WHERE season=?
       ORDER BY mu DESC, games DESC, account_ref LIMIT ?`,
    ).iterate(season, limit)) {
      ranked.push({
        ref: String(row.ref),
        ...ratingFromSkill({
          mu: Number(row.mu), variance: 0, games: Number(row.games), wins: Number(row.wins),
        }),
      });
    }
    return ranked;
  }
}
