import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { profileIconId } from "../../domain/profile-icon";
import type { RiotId } from "../../domain/riot-id";
import { ensureMmrAliasColumns, MMR_ALIAS_SCHEMA } from "./mmr-aliases";

type Season = "0" | "1" | "2" | "3";
export type SeasonResults = Partial<Record<Season, [number, number, number]>>;
export type Resolution = { state: "found"; results: SeasonResults } | { state: "missing" | "retry" };

function openDb(file: string, readOnly = false) {
  const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
  if (!sqlite) throw new Error("node:sqlite를 지원하는 Node.js가 필요합니다.");
  return new sqlite.DatabaseSync(file, { readOnly });
}

function publicDir(root: string) {
  return process.env.PENGU_MMR_DATA || join(root, "mmr-public");
}

function snapshotFile(root: string, generation: unknown) {
  if (typeof generation !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(generation)) {
    throw new Error("잘못된 MMR 세대입니다.");
  }
  return join(publicDir(root), "..", "mmr-private", `${generation}.sqlite`);
}

export function currentGeneration(root: string): string {
  const { generation } = JSON.parse(readFileSync(join(publicDir(root), "s3", "index.json"), "utf8"));
  if (!existsSync(snapshotFile(root, generation))) throw new Error("시즌 점수 DB가 없습니다.");
  return generation;
}

export function seasonResults(root: string, generation: string, ref: string): SeasonResults {
  // Open the immutable file named by the lease; never substitute a newer generation.
  const db = openDb(snapshotFile(root, generation), true);
  try {
    const results: SeasonResults = {};
    for (const { season, score, games, wins } of db.prepare(
      "SELECT season,score,games,wins FROM ratings WHERE account_ref=?",
    ).iterate(ref)) {
      if (typeof season !== "number" || ![0, 1, 2, 3].includes(season)
          || typeof score !== "number" || !Number.isSafeInteger(score)
          || typeof games !== "number" || !Number.isSafeInteger(games) || games < 1
          || typeof wins !== "number" || !Number.isSafeInteger(wins) || wins < 0 || wins > games) {
        throw new Error("시즌 점수 DB의 레코드가 올바르지 않습니다.");
      }
      results[String(season) as Season] = [score, games, wins];
    }
    return results;
  } finally { db.close(); }
}

// A narrow connection to the running collector. No migrations, claim recovery or queue writes.
export class ResolverStore {
  private connection?: DatabaseSync;
  constructor(private readonly file: string) {}

  private get db() {
    if (!this.connection) {
      if (!existsSync(this.file)) throw new Error("수집 DB가 없습니다.");
      this.connection = openDb(this.file);
      this.connection.exec("PRAGMA busy_timeout=250");
    }
    return this.connection;
  }

  reserve(clock = Date.now): number {
    // Recheck the shared row *after* obtaining the write lock, using a fresh
    // timestamp: time waiting for another collector must not count as spacing.
    const db = this.db;
    const next = db.prepare("SELECT MAX(next_call,blocked_until) AS due FROM lcu_limit WHERE id=1");
    const remaining = () => {
      const due = next.get()?.due;
      if (typeof due !== "number") throw new Error("공유 LCU 요청 예산이 없습니다.");
      return due - clock();
    };
    const delay = remaining();
    if (delay > 0) return delay;
    db.exec("BEGIN IMMEDIATE");
    try {
      const wait = remaining();
      if (wait <= 0) db.prepare("UPDATE lcu_limit SET next_call=? + interval_ms WHERE id=1").run(clock());
      db.exec("COMMIT");
      return Math.max(0, wait);
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  blockUntil(until: number) {
    this.db.prepare("UPDATE lcu_limit SET blocked_until=MAX(blocked_until,?) WHERE id=1").run(until);
  }

  promote(ref: string, id: RiotId, icon?: number | null): boolean {
    const db = this.db;
    db.exec("BEGIN IMMEDIATE");
    try {
      const game = db.prepare(`SELECT game_id FROM players
        WHERE account_ref=? AND platform='KR' AND game_id>0 ORDER BY game_id DESC LIMIT 1`).get(ref)?.game_id;
      if (typeof game === "number") {
        if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='mmr_aliases'").get()) db.exec(MMR_ALIAS_SCHEMA);
        ensureMmrAliasColumns(db);
        // A reassigned exact name can have a newer (or tied) historical game on
        // its previous owner. Retire that obsolete alias, not anybody's ratings.
        db.prepare(`DELETE FROM mmr_aliases WHERE game_name=? COLLATE NOCASE
          AND tag_line=? COLLATE NOCASE AND account_ref<>?`).run(id.gameName, id.tagLine, ref);
        // Live identity supersedes the historical name even at the SAME game ID.
        // Never invent a newer match, and don't rewrite an identical confirmation.
        const profileIcon = profileIconId(icon);
        db.prepare(`INSERT INTO mmr_aliases(account_ref,game_name,tag_line,game_id,profile_icon) VALUES(?,?,?,?,?)
          ON CONFLICT(account_ref) DO UPDATE SET game_name=excluded.game_name,tag_line=excluded.tag_line,
          game_id=excluded.game_id, profile_icon=COALESCE(excluded.profile_icon, mmr_aliases.profile_icon)
          WHERE excluded.game_id>=mmr_aliases.game_id AND
          (game_id<>excluded.game_id OR game_name<>excluded.game_name OR tag_line<>excluded.tag_line
           OR (excluded.profile_icon IS NOT NULL
             AND (profile_icon IS NULL OR profile_icon<>excluded.profile_icon)))`)
          .run(ref, id.gameName, id.tagLine, game, profileIcon);
      }
      db.exec("COMMIT");
      return typeof game === "number";
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  close() {
    this.connection?.close();
    this.connection = undefined;
  }
}
