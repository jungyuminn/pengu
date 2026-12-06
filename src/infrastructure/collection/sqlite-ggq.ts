import type { DatabaseSync } from "node:sqlite";

const SCHEMA = `CREATE TABLE IF NOT EXISTS ggq_queue(
  puuid TEXT PRIMARY KEY, page INTEGER NOT NULL, done INTEGER NOT NULL
) WITHOUT ROWID`;

export function ensureGqQueue(db: DatabaseSync): void {
  db.exec(SCHEMA);
}

export function seedGqQueue(db: DatabaseSync, puuids: readonly string[]): void {
  ensureGqQueue(db);
  const insert = db.prepare("INSERT OR IGNORE INTO ggq_queue(puuid,page,done) VALUES(?,1,0)");
  for (const puuid of puuids) {
    if (puuid) insert.run(puuid);
  }
}

export function listPeerPuuids(db: DatabaseSync): string[] {
  return (db.prepare("SELECT puuid FROM chain_peers").all() as Array<{ puuid: string }>)
    .map(row => row.puuid).filter(Boolean);
}

export function takeGqJob(db: DatabaseSync): { puuid: string; page: number } | null {
  ensureGqQueue(db);
  const row = db.prepare("SELECT puuid, page FROM ggq_queue WHERE done=0 ORDER BY page, puuid LIMIT 1")
    .get() as { puuid: string; page: number } | undefined;
  if (!row) return null;
  db.prepare("UPDATE ggq_queue SET done=2 WHERE puuid=? AND done=0").run(row.puuid);
  return row;
}

export function completeGqJob(db: DatabaseSync, puuid: string, nextPage: number | null): void {
  if (nextPage === null) db.prepare("UPDATE ggq_queue SET done=1 WHERE puuid=?").run(puuid);
  else db.prepare("UPDATE ggq_queue SET page=?, done=0 WHERE puuid=?").run(nextPage, puuid);
}

export function releaseGqJob(db: DatabaseSync, puuid: string): void {
  db.prepare("UPDATE ggq_queue SET done=0 WHERE puuid=? AND done=2").run(puuid);
}

export function hasGqPending(db: DatabaseSync): boolean {
  ensureGqQueue(db);
  return Boolean(db.prepare("SELECT 1 FROM ggq_queue WHERE done!=1 LIMIT 1").get());
}

export function releaseGqClaims(db: DatabaseSync): void {
  ensureGqQueue(db);
  db.exec("UPDATE ggq_queue SET done=0 WHERE done=2");
}
