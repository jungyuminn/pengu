import type { DatabaseSync } from "node:sqlite";

const SCHEMA = `CREATE TABLE IF NOT EXISTS ggq_queue(
  puuid TEXT PRIMARY KEY, page INTEGER NOT NULL, done INTEGER NOT NULL,
  hot INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID`;

export function ensureGqQueue(db: DatabaseSync): void {
  db.exec(SCHEMA);
  if (!hasColumn(db, "hot")) {
    db.exec("ALTER TABLE ggq_queue ADD COLUMN hot INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "seq")) {
    db.exec("ALTER TABLE ggq_queue ADD COLUMN seq INTEGER NOT NULL DEFAULT 0");
  }
  db.exec("CREATE INDEX IF NOT EXISTS ggq_take_seq ON ggq_queue(page DESC, seq DESC, puuid) WHERE done=0 AND hot=1");
}

export function seedGqQueue(db: DatabaseSync, puuids: readonly string[]): void {
  ensureGqQueue(db);
  const insert = db.prepare("INSERT OR IGNORE INTO ggq_queue(puuid,page,done,hot,seq) VALUES(?,1,0,0,0)");
  for (const puuid of puuids) {
    if (puuid) insert.run(puuid);
  }
}

export function seedGqHot(db: DatabaseSync, puuids: readonly string[]): void {
  ensureGqQueue(db);
  const seq = Date.now();
  const insert = db.prepare("INSERT OR IGNORE INTO ggq_queue(puuid,page,done,hot,seq) VALUES(?,1,0,1,?)");
  const bump = db.prepare("UPDATE ggq_queue SET hot=1, seq=? WHERE puuid=? AND done=0");
  const seen = new Set<string>();
  for (const puuid of puuids) {
    if (!puuid || seen.has(puuid)) continue;
    seen.add(puuid);
    insert.run(puuid, seq);
    bump.run(seq, puuid);
  }
}

/** Patch-day rewind: keep the roster, look at newest pages again. In-flight stays claimed. */
export function resetGqFront(db: DatabaseSync): number {
  ensureGqQueue(db);
  const seq = Date.now();
  db.prepare("UPDATE ggq_queue SET page=1, hot=1, seq=? WHERE done=2").run(seq);
  return Number(db.prepare("UPDATE ggq_queue SET page=1, done=0, hot=1, seq=? WHERE done!=2").run(seq).changes);
}

export function seedGqHotFromPatch(db: DatabaseSync, patch: string): void {
  if (!patch) return;
  ensureGqQueue(db);
  if (db.prepare("SELECT 1 FROM ggq_queue WHERE done=0 AND hot=1 AND seq>0 LIMIT 1").get()) return;
  const max = db.prepare("SELECT MAX(game_id) AS id FROM matches WHERE patch=?").get(patch) as { id?: number } | undefined;
  if (!max?.id) return;
  const rows = db.prepare(`
    SELECT p.puuid AS puuid FROM players pl
    JOIN chain_peers p ON p.ref = pl.account_ref
    WHERE pl.game_id=?
  `).all(max.id) as Array<{ puuid: string }>;
  seedGqHot(db, rows.map(row => row.puuid));
}

export function listPeerPuuids(db: DatabaseSync): string[] {
  return (db.prepare("SELECT puuid FROM chain_peers").all() as Array<{ puuid: string }>)
    .map(row => row.puuid).filter(Boolean);
}

function claimGqJob(db: DatabaseSync, puuid: string): void {
  db.prepare("UPDATE ggq_queue SET done=2 WHERE puuid=? AND done=0").run(puuid);
}

export function takeGqJob(db: DatabaseSync): { puuid: string; page: number } | null {
  ensureGqQueue(db);
  const hot = db.prepare(
    `SELECT puuid, page FROM ggq_queue INDEXED BY ggq_take_seq
     WHERE done=0 AND hot=1 ORDER BY page DESC, seq DESC, puuid LIMIT 1`,
  ).get() as { puuid: string; page: number } | undefined;
  const row = hot ?? db.prepare(
    "SELECT puuid, page FROM ggq_queue WHERE done=0 ORDER BY page DESC, puuid LIMIT 1",
  ).get() as { puuid: string; page: number } | undefined;
  if (!row) return null;
  claimGqJob(db, row.puuid);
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

function hasColumn(db: DatabaseSync, column: string): boolean {
  return (db.prepare("PRAGMA table_info(ggq_queue)").all() as Array<{ name: string }>)
    .some(row => row.name === column);
}
