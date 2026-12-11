import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ensureGqQueue } from "./sqlite-ggq";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function seedLinkedGqHistory(db: DatabaseSync): number {
  ensureGqQueue(db);
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='mmr_account_links'").get()) {
    return 0;
  }
  const linked = new Set<string>();
  for (const row of db.prepare("SELECT left_ref, right_ref FROM mmr_account_links").iterate()) {
    if (typeof row.left_ref === "string") linked.add(row.left_ref);
    if (typeof row.right_ref === "string") linked.add(row.right_ref);
  }
  if (!linked.size) return 0;
  const targets: string[] = [];
  for (const row of db.prepare("SELECT puuid FROM ggq_queue").iterate()) {
    const puuid = typeof row.puuid === "string" ? row.puuid : "";
    if (!puuid || UUID.test(puuid)) continue;
    const ref = createHash("sha256").update(puuid).digest("hex");
    if (linked.has(ref)) targets.push(puuid);
  }
  const update = db.prepare(
    "UPDATE ggq_queue SET done=0, page=1, hot=1, seq=1, deep=1 WHERE puuid=?",
  );
  db.exec("BEGIN");
  try {
    for (let i = 0; i < targets.length; i++) {
      update.run(targets[i]);
      if ((i + 1) % 500 === 0) {
        db.exec("COMMIT");
        db.exec("BEGIN");
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return targets.length;
}
