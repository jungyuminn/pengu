import type { DatabaseSync } from "node:sqlite";
import { COLLECTION_PLATFORM, positiveId, type MatchSample } from "../../domain/collection-match";
import { observedRiotId } from "../../domain/mmr-aliases";

export const MMR_ALIAS_SCHEMA = `
  CREATE TABLE IF NOT EXISTS main.mmr_aliases(
    account_ref TEXT PRIMARY KEY, game_name TEXT NOT NULL, tag_line TEXT NOT NULL,
    game_id INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS main.mmr_alias_names ON mmr_aliases(
    game_name COLLATE NOCASE, tag_line COLLATE NOCASE, game_id DESC
  );`;

// Use a direct connection for backfill; opening a CollectionStore can release claimed jobs.
// The caller can group writes in its existing transaction. A replay cannot regress a rename.
export function prepareMmrAliasWriter(db: DatabaseSync) {
  const observation = "SELECT 1 FROM main.players WHERE platform='KR' AND game_id=$game AND account_ref=$ref";
  if (!db.prepare(`SELECT 1 FROM main.sqlite_schema WHERE type='index'
    AND name='mmr_alias_names' AND tbl_name='mmr_aliases'`).get()) {
    // Do not turn an empty/unsupported file into a partially initialized collector DB.
    db.prepare(observation);
    db.exec(MMR_ALIAS_SCHEMA);
  }
  const upsert = db.prepare(`
    INSERT INTO main.mmr_aliases(account_ref, game_name, tag_line, game_id)
    SELECT $ref, $name, $tag, $game
    WHERE EXISTS (${observation})
    ON CONFLICT(account_ref) DO UPDATE SET
      game_name=excluded.game_name, tag_line=excluded.tag_line, game_id=excluded.game_id
    WHERE excluded.game_id > mmr_aliases.game_id`);
  return (accountRef: unknown, gameName: unknown, tagLine: unknown, gameId: unknown): boolean => {
    if (typeof accountRef !== "string" || !/^[a-f0-9]{64}$/.test(accountRef) || !positiveId(gameId)) return false;
    const id = observedRiotId({ gameName, tagLine });
    if (!id) return false;
    return Boolean(upsert.run({ $ref: accountRef, $name: id.gameName, $tag: id.tagLine, $game: gameId }).changes);
  };
}

export function saveMmrAliases(db: DatabaseSync, game: MatchSample): void {
  if (game.platform !== COLLECTION_PLATFORM || !game.players.some(p => p.account && p.riotId)) return;
  const write = prepareMmrAliasWriter(db);
  for (const { account, riotId } of game.players) {
    if (account && riotId) write(account, riotId.gameName, riotId.tagLine, game.gameId);
  }
}

export function importMmrAliases(db: DatabaseSync): void {
  if (!db.prepare("SELECT 1 FROM src.sqlite_schema WHERE type='table' AND name='mmr_aliases'").get()) return;
  const write = prepareMmrAliasWriter(db);
  for (const row of db.prepare("SELECT account_ref, game_name, tag_line, game_id FROM src.mmr_aliases").iterate()) {
    write(row.account_ref, row.game_name, row.tag_line, row.game_id);
  }
}
