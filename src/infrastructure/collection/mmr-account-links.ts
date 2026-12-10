import type { DatabaseSync } from "node:sqlite";
import { COLLECTION_PLATFORM, type MatchSample } from "../../domain/collection-match";
import { linkedAccountCanonicals } from "../../domain/mmr-account-links";

export const MMR_ACCOUNT_LINK_SCHEMA = `
  CREATE TABLE IF NOT EXISTS main.mmr_account_links(
    left_ref TEXT NOT NULL, right_ref TEXT NOT NULL,
    PRIMARY KEY(left_ref, right_ref)
  ) WITHOUT ROWID;`;

const HASH = /^[a-f0-9]{64}$/;

function ensureLinks(db: DatabaseSync): boolean {
  if (db.prepare("SELECT 1 FROM main.sqlite_schema WHERE type='table' AND name='mmr_account_links'").get()) {
    return true;
  }
  if (!db.prepare("SELECT 1 FROM main.sqlite_schema WHERE type='table' AND name='players'").get()) return false;
  db.exec(MMR_ACCOUNT_LINK_SCHEMA);
  return true;
}

export function saveAccountLinks(db: DatabaseSync, game: MatchSample): void {
  if (game.platform !== COLLECTION_PLATFORM || !ensureLinks(db)) return;
  const stored = db.prepare(
    "SELECT participant, account_ref AS ref FROM players WHERE platform=? AND game_id=?",
  );
  const write = db.prepare("INSERT OR IGNORE INTO main.mmr_account_links(left_ref, right_ref) VALUES(?,?)");
  const seats = new Map<number, string>();
  for (const row of stored.all(game.platform, game.gameId) as Array<{ participant: number; ref: unknown }>) {
    if (typeof row.ref === "string" && HASH.test(row.ref)) seats.set(Number(row.participant), row.ref);
  }
  for (const player of game.players) {
    const incoming = player.account;
    const seen = seats.get(player.participantId);
    if (typeof incoming !== "string" || !HASH.test(incoming) || !seen || seen === incoming) continue;
    write.run(incoming < seen ? incoming : seen, incoming < seen ? seen : incoming);
  }
}

export function mmrAccountCanonicals(db: DatabaseSync): Map<string, string> {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='mmr_account_links'").get()) {
    return new Map();
  }
  const pairs: Array<readonly [string, string]> = [];
  for (const row of db.prepare("SELECT left_ref, right_ref FROM mmr_account_links").iterate()) {
    if (typeof row.left_ref === "string" && typeof row.right_ref === "string") {
      pairs.push([row.left_ref, row.right_ref]);
    }
  }
  return linkedAccountCanonicals(pairs);
}
