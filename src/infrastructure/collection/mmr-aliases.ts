import type { DatabaseSync } from "node:sqlite";
import { COLLECTION_PLATFORM, positiveId, type MatchSample } from "../../domain/collection-match";
import { observedRiotId } from "../../domain/mmr-aliases";
import { profileIconId } from "../../domain/profile-icon";

export const MMR_ALIAS_SCHEMA = `
  CREATE TABLE IF NOT EXISTS main.mmr_aliases(
    account_ref TEXT PRIMARY KEY, game_name TEXT NOT NULL, tag_line TEXT NOT NULL,
    game_id INTEGER NOT NULL, profile_icon INTEGER
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS main.mmr_alias_names ON mmr_aliases(
    game_name COLLATE NOCASE, tag_line COLLATE NOCASE, game_id DESC
  );`;

export function ensureMmrAliasColumns(db: DatabaseSync, schema = "main"): void {
  const cols = db.prepare(`PRAGMA ${schema}.table_info(mmr_aliases)`).all() as Array<{ name: string }>;
  if (cols.length && !cols.some(col => col.name === "profile_icon")) {
    db.exec(`ALTER TABLE ${schema}.mmr_aliases ADD COLUMN profile_icon INTEGER`);
  }
}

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
  ensureMmrAliasColumns(db);
  const upsert = db.prepare(`
    INSERT INTO main.mmr_aliases(account_ref, game_name, tag_line, game_id, profile_icon)
    SELECT $ref, $name, $tag, $game, $icon
    WHERE EXISTS (${observation})
    ON CONFLICT(account_ref) DO UPDATE SET
      game_name=CASE WHEN excluded.game_id > mmr_aliases.game_id THEN excluded.game_name ELSE mmr_aliases.game_name END,
      tag_line=CASE WHEN excluded.game_id > mmr_aliases.game_id THEN excluded.tag_line ELSE mmr_aliases.tag_line END,
      game_id=CASE WHEN excluded.game_id > mmr_aliases.game_id THEN excluded.game_id ELSE mmr_aliases.game_id END,
      profile_icon=CASE
        WHEN excluded.game_id > mmr_aliases.game_id THEN COALESCE(excluded.profile_icon, mmr_aliases.profile_icon)
        WHEN excluded.profile_icon IS NOT NULL AND mmr_aliases.profile_icon IS NULL THEN excluded.profile_icon
        ELSE mmr_aliases.profile_icon END
    WHERE excluded.game_id > mmr_aliases.game_id
       OR (excluded.profile_icon IS NOT NULL AND mmr_aliases.profile_icon IS NULL
           AND excluded.game_id >= mmr_aliases.game_id)`);
  return (accountRef: unknown, gameName: unknown, tagLine: unknown, gameId: unknown,
    icon?: unknown): boolean => {
    if (typeof accountRef !== "string" || !/^[a-f0-9]{64}$/.test(accountRef) || !positiveId(gameId)) return false;
    const id = observedRiotId({ gameName, tagLine });
    if (!id) return false;
    return Boolean(upsert.run({
      $ref: accountRef, $name: id.gameName, $tag: id.tagLine, $game: gameId, $icon: profileIconId(icon),
    }).changes);
  };
}

export function saveMmrAliases(db: DatabaseSync, game: MatchSample): void {
  if (game.platform !== COLLECTION_PLATFORM || !game.players.some(p => p.account && p.riotId)) return;
  const write = prepareMmrAliasWriter(db);
  for (const player of game.players) {
    if (player.account && player.riotId) {
      write(player.account, player.riotId.gameName, player.riotId.tagLine, game.gameId, player.profileIconId);
    }
  }
}

export function importMmrAliases(db: DatabaseSync): void {
  if (!db.prepare("SELECT 1 FROM src.sqlite_schema WHERE type='table' AND name='mmr_aliases'").get()) return;
  const write = prepareMmrAliasWriter(db);
  const hasIcon = (db.prepare("PRAGMA src.table_info(mmr_aliases)").all() as Array<{ name: string }>)
    .some(col => col.name === "profile_icon");
  const rows = db.prepare(hasIcon
    ? "SELECT account_ref, game_name, tag_line, game_id, profile_icon FROM src.mmr_aliases"
    : "SELECT account_ref, game_name, tag_line, game_id FROM src.mmr_aliases");
  for (const row of rows.iterate()) {
    write(row.account_ref, row.game_name, row.tag_line, row.game_id, row.profile_icon);
  }
}
