import type { DatabaseSync } from "node:sqlite";
import { COLLECTION_PLATFORM } from "../../domain/collection-match";
import { mayhemSeason, type MayhemSeason } from "../../domain/mayhem-seasons";
import { replayMayhemMmr, type MmrPlayer, type MmrRating } from "../../domain/mayhem-mmr";

// The collection only stores Mayhem. Its primary key (platform,game_id,participant)
// supplies both this region filter and the replay order without a join or temp sort.
export const MMR_PLAYERS_SQL = `SELECT game_id, participant, team, win, account_ref AS account
  FROM players WHERE platform=? AND game_id>0 ORDER BY game_id, participant`;

type PlayerRow = MmrPlayer & { game_id: number };

function* readMatches(rows: Iterable<PlayerRow>): Generator<readonly MmrPlayer[]> {
  const match: MmrPlayer[] = [];
  let gameId: number | undefined, overflow = false;
  for (const row of rows) {
    if (row.game_id !== gameId) {
      if (!overflow && match.length === 10) yield match;
      gameId = row.game_id;
      match.length = 0;
      overflow = false;
    }
    // Never replay the first ten rows of an oversized game or buffer its excess rows.
    if (match.length < 10) match.push(row);
    else overflow = true;
  }
  if (!overflow && match.length === 10) yield match;
}

/** Read-only snapshot of KR ratings over all collected patches, keyed by account_ref. */
export function readMmrRatings(db: DatabaseSync, season?: MayhemSeason): Map<string, MmrRating> {
  // Pre-v5 collections have no player identity at all. Do not migrate a reader's DB.
  const columns = db.prepare("PRAGMA table_info(players)").all();
  if (columns.length && !columns.some(column => column.name === "account_ref")) return new Map();
  if (season === undefined) {
    return replayMayhemMmr(readMatches(db.prepare(MMR_PLAYERS_SQL).iterate(COLLECTION_PLATFORM) as Iterable<PlayerRow>));
  }
  const patches = db.prepare("SELECT DISTINCT patch FROM matches").all().map(row => String(row.patch))
    .filter(patch => mayhemSeason(patch) === season);
  if (!patches.length) return new Map();
  const rows = db.prepare(`SELECT m.game_id, p.participant, p.team, p.win, p.account_ref AS account
    FROM matches AS m NOT INDEXED CROSS JOIN players AS p
    ON p.platform=m.platform AND p.game_id=m.game_id
    WHERE m.platform=? AND m.game_id>0 AND m.patch IN (${patches.map(() => "?").join(",")})
    ORDER BY m.game_id, p.participant`).iterate(COLLECTION_PLATFORM, ...patches);
  return replayMayhemMmr(readMatches(rows as Iterable<PlayerRow>));
}
