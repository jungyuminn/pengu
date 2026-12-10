import type { DatabaseSync } from "node:sqlite";
import { COLLECTION_PLATFORM } from "../../domain/collection-match";
import { remapMmrAccount } from "../../domain/mmr-account-links";
import { mayhemSeason, type MayhemSeason } from "../../domain/mayhem-seasons";
import { applyMayhemMmr, freezeMmrRatings, replayMayhemMmr, type MmrPlayer, type MmrRating, type MmrSkill } from "../../domain/mayhem-mmr";
import { mmrAccountCanonicals } from "./mmr-account-links";

// The collection only stores Mayhem. Its primary key (platform,game_id,participant)
// supplies both this region filter and the replay order without a join or temp sort.
export const MMR_PLAYERS_SQL = `SELECT game_id, participant, team, win, account_ref AS account
  FROM players WHERE platform=? AND game_id>0 ORDER BY game_id, participant`;

type PlayerRow = MmrPlayer & { game_id: number };

export type MmrGame = { gameId: number; players: readonly MmrPlayer[] | null };

function* readMatches(rows: Iterable<PlayerRow>): Generator<readonly MmrPlayer[]> {
  for (const { players } of readGames(rows)) {
    if (players) yield players;
  }
}

function* readGames(rows: Iterable<PlayerRow>): Generator<MmrGame> {
  const match: MmrPlayer[] = [];
  let gameId: number | undefined, overflow = false;
  for (const row of rows) {
    if (row.game_id !== gameId) {
      if (gameId !== undefined) yield { gameId, players: !overflow && match.length === 10 ? match.slice() : null };
      gameId = row.game_id;
      match.length = 0;
      overflow = false;
    }
    if (match.length < 10) match.push(row);
    else overflow = true;
  }
  if (gameId !== undefined) yield { gameId, players: !overflow && match.length === 10 ? match.slice() : null };
}

function* remapRows(rows: Iterable<PlayerRow>, canonical: ReadonlyMap<string, string>): Generator<PlayerRow> {
  if (!canonical.size) {
    yield* rows;
    return;
  }
  for (const row of rows) {
    const account = remapMmrAccount(row.account, canonical);
    yield account === row.account ? row : { ...row, account };
  }
}

function seasonPatches(db: DatabaseSync, season: MayhemSeason): string[] {
  return db.prepare("SELECT DISTINCT patch FROM matches").all().map(row => String(row.patch))
    .filter(patch => mayhemSeason(patch) === season);
}

function seasonRows(db: DatabaseSync, season: MayhemSeason, afterGameId: number): Iterable<PlayerRow> {
  const patches = seasonPatches(db, season);
  if (!patches.length) return [];
  const bound = afterGameId > 0 ? "AND m.game_id>?" : "AND m.game_id>0";
  const sql = `SELECT m.game_id, p.participant, p.team, p.win, p.account_ref AS account
    FROM matches AS m NOT INDEXED CROSS JOIN players AS p
    ON p.platform=m.platform AND p.game_id=m.game_id
    WHERE m.platform=? ${bound} AND m.patch IN (${patches.map(() => "?").join(",")})
    ORDER BY m.game_id, p.participant`;
  const args = afterGameId > 0
    ? [COLLECTION_PLATFORM, afterGameId, ...patches]
    : [COLLECTION_PLATFORM, ...patches];
  return db.prepare(sql).iterate(...args) as Iterable<PlayerRow>;
}

function hasAccountRef(db: DatabaseSync): boolean {
  const columns = db.prepare("PRAGMA table_info(players)").all();
  return !columns.length || columns.some(column => column.name === "account_ref");
}

/** Read-only snapshot of KR ratings over all collected patches, keyed by account_ref. */
export function readMmrRatings(
  db: DatabaseSync, season?: MayhemSeason, canonical?: ReadonlyMap<string, string>,
): Map<string, MmrRating> {
  // Pre-v5 collections have no player identity at all. Do not migrate a reader's DB.
  if (!hasAccountRef(db)) return new Map();
  const links = canonical ?? mmrAccountCanonicals(db);
  if (season === undefined) {
    return replayMayhemMmr(readMatches(remapRows(
      db.prepare(MMR_PLAYERS_SQL).iterate(COLLECTION_PLATFORM) as Iterable<PlayerRow>, links,
    )));
  }
  const skills = new Map<string, MmrSkill>();
  applySeasonMmr(db, season, skills, 0, links);
  return freezeMmrRatings(skills);
}

export function applySeasonMmr(
  db: DatabaseSync,
  season: MayhemSeason,
  skills: Map<string, MmrSkill>,
  afterGameId: number,
  canonical: ReadonlyMap<string, string>,
  prior?: (refs: readonly string[]) => Map<string, MmrSkill>,
): { lastGameId: number; applied: number } {
  if (!hasAccountRef(db)) return { lastGameId: afterGameId, applied: 0 };
  let lastGameId = afterGameId, applied = 0;
  for (const game of readGames(remapRows(seasonRows(db, season, afterGameId), canonical))) {
    lastGameId = Math.max(lastGameId, game.gameId);
    if (!game.players) continue;
    if (prior) {
      const missing: string[] = [];
      for (const row of game.players) {
        if (row.account && !skills.has(row.account)) missing.push(row.account);
      }
      if (missing.length) {
        for (const [ref, skill] of prior(missing)) skills.set(ref, skill);
      }
    }
    applied += applyMayhemMmr(skills, [game.players]);
  }
  return { lastGameId, applied };
}
