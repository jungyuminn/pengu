import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { GGQ_LINK_START_PAGE } from "./ggq-client";
import { ensureGqQueue } from "./sqlite-ggq";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sha(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function linkedRefs(db: DatabaseSync): { linked: Set<string>; other: Map<string, string[]> } {
  const linked = new Set<string>();
  const other = new Map<string, string[]>();
  const add = (from: string, to: string) => {
    const row = other.get(from);
    if (row) row.push(to);
    else other.set(from, [to]);
  };
  for (const row of db.prepare("SELECT left_ref, right_ref FROM mmr_account_links").iterate()) {
    const left = typeof row.left_ref === "string" ? row.left_ref : "";
    const right = typeof row.right_ref === "string" ? row.right_ref : "";
    if (!left || !right) continue;
    linked.add(left);
    linked.add(right);
    add(left, right);
    add(right, left);
  }
  return { linked, other };
}

function fillTemp(db: DatabaseSync, sql: string, values: readonly string[]): void {
  const insert = db.prepare(sql);
  db.exec("BEGIN");
  try {
    for (let i = 0; i < values.length; i++) {
      insert.run(values[i]);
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
}

function gqPuuidFor(
  ref: string,
  other: Map<string, string[]>,
  puuidOf: (account: string) => string | undefined,
): string | null {
  for (const candidate of [ref, ...other.get(ref) ?? []]) {
    const puuid = puuidOf(candidate);
    if (puuid && !UUID.test(puuid)) return puuid;
  }
  return null;
}

export function seedGqLinkBridges(db: DatabaseSync): number {
  ensureGqQueue(db);
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='mmr_account_links'").get()) {
    return 0;
  }
  const { linked, other } = linkedRefs(db);
  if (!linked.size) return 0;

  const unlinked: string[] = [];
  for (const row of db.prepare("SELECT ref, puuid FROM chain_peers").iterate()) {
    const ref = typeof row.ref === "string" ? row.ref : "";
    const puuid = typeof row.puuid === "string" ? row.puuid : "";
    if (ref && puuid && UUID.test(puuid) && !linked.has(sha(puuid))) unlinked.push(ref);
  }
  if (!unlinked.length) return 0;

  db.exec("CREATE TEMP TABLE IF NOT EXISTS unlinked_ref(ref TEXT PRIMARY KEY) WITHOUT ROWID");
  db.exec("DELETE FROM unlinked_ref");
  fillTemp(db, "INSERT OR IGNORE INTO unlinked_ref(ref) VALUES(?)", unlinked);

  db.exec(`CREATE TEMP TABLE IF NOT EXISTS unlinked_games(
    platform TEXT NOT NULL, game_id INTEGER NOT NULL, PRIMARY KEY(platform, game_id)
  ) WITHOUT ROWID`);
  db.exec("DELETE FROM unlinked_games");
  db.exec(`
    INSERT OR IGNORE INTO unlinked_games(platform, game_id)
    SELECT p.platform, p.game_id FROM unlinked_ref u
    JOIN players p ON p.account_ref = u.ref
  `);

  const peer = db.prepare("SELECT puuid AS id FROM chain_peers WHERE ref=?");
  const puuidOf = (account: string) => {
    const row = peer.get(account) as { id?: string } | undefined;
    return typeof row?.id === "string" ? row.id : undefined;
  };

  const targets = new Set<string>();
  const teammates = db.prepare(`
    SELECT DISTINCT p.account_ref AS ref
    FROM unlinked_games g
    JOIN players p ON p.platform = g.platform AND p.game_id = g.game_id
    WHERE p.account_ref IS NOT NULL
  `);
  for (const row of teammates.iterate()) {
    const ref = typeof row.ref === "string" ? row.ref : "";
    if (!ref || !linked.has(ref)) continue;
    const puuid = gqPuuidFor(ref, other, puuidOf);
    if (puuid) targets.add(puuid);
  }

  const seq = Date.now();
  const insert = db.prepare(
    "INSERT OR IGNORE INTO ggq_queue(puuid,page,done,hot,seq,deep) VALUES(?,?,0,1,?,1)",
  );
  const bump = db.prepare(
    "UPDATE ggq_queue SET done=0, page=?, hot=1, seq=?, deep=1 WHERE puuid=?",
  );
  const page = GGQ_LINK_START_PAGE;
  const list = [...targets];
  db.exec("BEGIN");
  try {
    for (let i = 0; i < list.length; i++) {
      insert.run(list[i], page, seq);
      bump.run(page, seq, list[i]);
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
  return list.length;
}
