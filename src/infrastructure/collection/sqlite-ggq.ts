import type { DatabaseSync } from "node:sqlite";

const SCHEMA = `CREATE TABLE IF NOT EXISTS ggq_queue(
  puuid TEXT PRIMARY KEY, page INTEGER NOT NULL, done INTEGER NOT NULL,
  hot INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ggq_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID`;

export function ensureGqQueue(db: DatabaseSync): void {
  db.exec(SCHEMA);
  if (!hasColumn(db, "hot")) {
    db.exec("ALTER TABLE ggq_queue ADD COLUMN hot INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "seq")) {
    db.exec("ALTER TABLE ggq_queue ADD COLUMN seq INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "deep")) {
    db.exec("ALTER TABLE ggq_queue ADD COLUMN deep INTEGER NOT NULL DEFAULT 0");
    db.exec("DROP INDEX IF EXISTS ggq_take_seq");
    db.exec("DROP INDEX IF EXISTS ggq_take_alpha");
  }
  db.exec("CREATE INDEX IF NOT EXISTS ggq_take_seq ON ggq_queue(page DESC, seq DESC, puuid) WHERE done=0 AND hot=1 AND deep=0");
  db.exec("CREATE INDEX IF NOT EXISTS ggq_take_alpha ON ggq_queue(page, puuid) WHERE done=0 AND hot=1 AND deep=0");
  db.exec("CREATE INDEX IF NOT EXISTS ggq_take_deep ON ggq_queue(page, puuid) WHERE done=0 AND deep=1");
}

export function gqTakeAlpha(): boolean {
  return process.env.PENGU_GGQ_TAKE?.trim() === "alpha";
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
  const bump = db.prepare(`
    UPDATE ggq_queue
    SET page=CASE WHEN done=1 THEN 1 ELSE page END,
        done=CASE WHEN done=1 THEN 0 ELSE done END,
        hot=1, seq=?
    WHERE puuid=? AND done IN (0, 1)
  `);
  const seen = new Set<string>();
  for (const puuid of puuids) {
    if (!puuid || seen.has(puuid)) continue;
    seen.add(puuid);
    insert.run(puuid, seq);
    bump.run(seq, puuid);
  }
}

/** Rows parked as empty/old — never treat as GGQ-hot. */
export function coolGqParked(db: DatabaseSync): number {
  ensureGqQueue(db);
  return Number(db.prepare("UPDATE ggq_queue SET hot=0 WHERE done=0 AND seq=0 AND hot=1").run().changes);
}

/** Extra-page linking jobs — leave the live current-patch queue. */
export function parkGqDeepJobs(db: DatabaseSync): number {
  ensureGqQueue(db);
  return Number(db.prepare("UPDATE ggq_queue SET done=1, deep=0 WHERE deep=1").run().changes);
}

/** Newest current-patch game only — used when the hot queue is empty. */
export function seedGqHotFromPatch(db: DatabaseSync, patch: string): void {
  if (!patch) return;
  ensureGqQueue(db);
  if (db.prepare("SELECT 1 FROM ggq_queue WHERE done=0 AND hot=1 LIMIT 1").get()) return;
  const max = db.prepare("SELECT MAX(game_id) AS id FROM matches WHERE patch=?").get(patch) as { id?: number } | undefined;
  if (!max?.id) return;
  const rows = db.prepare(`
    SELECT p.puuid AS puuid FROM players pl
    JOIN chain_peers p ON p.ref = pl.account_ref
    WHERE pl.game_id=? AND p.puuid != ''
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
  const hot = gqTakeAlpha()
    ? db.prepare(
      `SELECT puuid, page FROM ggq_queue INDEXED BY ggq_take_alpha
       WHERE done=0 AND hot=1 AND deep=0 ORDER BY page, puuid LIMIT 1`,
    ).get() as { puuid: string; page: number } | undefined
    : db.prepare(
      `SELECT puuid, page FROM ggq_queue INDEXED BY ggq_take_seq
       WHERE done=0 AND hot=1 AND deep=0 ORDER BY page DESC, seq DESC, puuid LIMIT 1`,
    ).get() as { puuid: string; page: number } | undefined;
  const row = hot ?? db.prepare(
    "SELECT puuid, page FROM ggq_queue WHERE done=0 AND deep=0 ORDER BY page DESC, puuid LIMIT 1",
  ).get() as { puuid: string; page: number } | undefined;
  if (!row) return null;
  claimGqJob(db, row.puuid);
  return row;
}

export function takeGqDeepJob(db: DatabaseSync): { puuid: string; page: number } | null {
  ensureGqQueue(db);
  const row = db.prepare(
    `SELECT puuid, page FROM ggq_queue INDEXED BY ggq_take_deep
     WHERE done=0 AND deep=1 ORDER BY page, puuid LIMIT 1`,
  ).get() as { puuid: string; page: number } | undefined;
  if (!row) return null;
  claimGqJob(db, row.puuid);
  return row;
}

export function completeGqJob(db: DatabaseSync, puuid: string, nextPage: number | null): void {
  ensureGqQueue(db);
  if (nextPage === null) db.prepare("UPDATE ggq_queue SET done=1, deep=0 WHERE puuid=?").run(puuid);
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
