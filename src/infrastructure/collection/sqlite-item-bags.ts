import type { DatabaseSync } from "node:sqlite";
import type { MatchSample } from "../../domain/collection-match";
import type { ChampionBuildRate } from "../../domain/collection-rates";
import { clusterItemBuildGroups, ITEM_BUILD_MIN_ITEMS, normalizeItemBag } from "../../domain/item-builds";

type MatchRow = { platform?: string; game_id?: number };
type ItemRow = {
  champion?: number;
  platform?: string;
  game_id?: number;
  participant?: number;
  item?: number;
};
type BagRow = { champion?: number; items?: string; holders?: number };
type MatchQuery = { iterate: (...params: (string | number)[]) => Iterable<MatchRow> };
type ItemQuery = { iterate: () => Iterable<ItemRow> };
type BagGroup = { items: number[]; n: number };

const CHUNK = 2000;
const TOP_BAGS = 80;
const BAG_SQL = `SELECT champion, items, holders FROM (
  SELECT champion, items, holders,
    ROW_NUMBER() OVER (PARTITION BY champion ORDER BY holders DESC) AS rn
  FROM rate_champion_bags WHERE patch=?
) ranked WHERE rn <= ${TOP_BAGS}`;
const BAG_TABLES = `
  CREATE TABLE IF NOT EXISTS rate_champion_bags(
    patch TEXT NOT NULL, champion INTEGER NOT NULL, items TEXT NOT NULL, holders INTEGER NOT NULL,
    PRIMARY KEY(patch, champion, items)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS rate_bag_done(
    platform TEXT NOT NULL, game_id INTEGER NOT NULL,
    PRIMARY KEY(platform, game_id)) WITHOUT ROWID;`;
const ITEM_SQL = `SELECT p.champion AS champion, p.platform AS platform, p.game_id AS game_id,
      p.participant AS participant, i.item AS item
     FROM bag_chunk c
     JOIN items i USING(platform, game_id)
     JOIN players p USING(platform, game_id, participant)
     WHERE i.slot BETWEEN 1 AND 6 AND i.item > 0
     ORDER BY p.platform, p.game_id, p.participant`;
const NEXT_SQL = `SELECT platform, game_id FROM matches
     WHERE patch=? AND (platform > ? OR (platform = ? AND game_id > ?))
     ORDER BY platform, game_id
     LIMIT ${CHUNK}`;

export function addMatchBags(db: DatabaseSync, game: MatchSample, patch: string): void {
  ensureBagTables(db);
  if (!db.prepare("INSERT INTO rate_bag_done VALUES(?,?) ON CONFLICT DO NOTHING").run(game.platform, game.gameId).changes) {
    return;
  }
  const bump = db.prepare(
    `INSERT INTO rate_champion_bags(patch, champion, items, holders) VALUES(?,?,?,1)
     ON CONFLICT(patch, champion, items) DO UPDATE SET holders=holders+1`,
  );
  for (const player of game.players) {
    const key = bagKey(player.items);
    if (key) bump.run(patch, player.championId, key);
  }
}

export function readChampionBuildRates(db: DatabaseSync, patch: string): ChampionBuildRate[] {
  if (!Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='items'").get())) return [];
  ensureBagTables(db);
  backfillBagRates(db, patch);
  const grouped = new Map<number, BagGroup[]>();
  for (const row of db.prepare(BAG_SQL).iterate(patch) as Iterable<BagRow>) {
    const champion = Number(row.champion);
    const holders = Number(row.holders);
    const items = normalizeItemBag((row.items ?? "").split(",").map(Number));
    if (!Number.isInteger(champion) || champion <= 0 || !Number.isInteger(holders) || holders <= 0) continue;
    if (items.length < ITEM_BUILD_MIN_ITEMS) continue;
    const list = grouped.get(champion) ?? [];
    list.push({ items, n: holders });
    grouped.set(champion, list);
  }
  const rows: ChampionBuildRate[] = [];
  for (const [champion, groups] of grouped) {
    for (const build of clusterItemBuildGroups(groups)) {
      rows.push({
        champion,
        signature: build.signature,
        items: build.items,
        holders: build.holders,
      });
    }
  }
  return rows;
}

export function bagKey(ids: readonly (number | null)[]): string | null {
  const items = normalizeItemBag(ids.slice(0, 6).flatMap((id) => (id != null && id > 0 ? [id] : [])));
  if (items.length < ITEM_BUILD_MIN_ITEMS) return null;
  return [...items].sort((left, right) => left - right).join(",");
}

function ensureBagTables(db: DatabaseSync): void {
  db.exec(BAG_TABLES);
}

function backfillBagRates(db: DatabaseSync, patch: string): void {
  db.exec(
    "CREATE TEMP TABLE IF NOT EXISTS bag_chunk(platform TEXT NOT NULL, game_id INTEGER NOT NULL, PRIMARY KEY(platform, game_id)) WITHOUT ROWID",
  );
  const next = db.prepare(NEXT_SQL) as unknown as MatchQuery;
  const insert = db.prepare("INSERT OR IGNORE INTO bag_chunk VALUES(?,?)");
  const mark = db.prepare("INSERT OR IGNORE INTO rate_bag_done SELECT platform, game_id FROM bag_chunk");
  const clear = db.prepare("DELETE FROM bag_chunk");
  const items = db.prepare(ITEM_SQL) as unknown as ItemQuery;
  const cursor = db.prepare(
    "SELECT platform, game_id FROM rate_bag_done ORDER BY platform DESC, game_id DESC LIMIT 1",
  ).get() as MatchRow | undefined;
  let platform = String(cursor?.platform ?? "");
  let gameId = Number(cursor?.game_id ?? 0);
  for (;;) {
    const rows = [...next.iterate(patch, platform, platform, gameId)];
    if (!rows.length) return;
    db.exec("BEGIN");
    try {
      for (const row of rows) {
        if (!row.platform || !Number.isInteger(Number(row.game_id))) continue;
        insert.run(row.platform, Number(row.game_id));
      }
      bumpBags(db, patch, items.iterate());
      mark.run();
      clear.run();
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    const last = rows[rows.length - 1]!;
    platform = String(last.platform ?? platform);
    gameId = Number(last.game_id);
  }
}

function bumpBags(db: DatabaseSync, patch: string, rows: Iterable<ItemRow>): void {
  const bump = db.prepare(
    `INSERT INTO rate_champion_bags(patch, champion, items, holders) VALUES(?,?,?,1)
     ON CONFLICT(patch, champion, items) DO UPDATE SET holders=holders+1`,
  );
  let currentKey = "";
  let currentChampion = 0;
  let currentBag: number[] = [];
  const flush = () => {
    const key = bagKey(currentBag);
    currentBag = [];
    if (!currentChampion || !key) return;
    bump.run(patch, currentChampion, key);
  };
  for (const row of rows) {
    const champion = Number(row.champion);
    const item = Number(row.item);
    if (!Number.isInteger(champion) || champion <= 0 || !Number.isInteger(item) || item <= 0) continue;
    const key = `${row.platform}\0${row.game_id}\0${row.participant}`;
    if (key !== currentKey) {
      flush();
      currentKey = key;
      currentChampion = champion;
    }
    currentBag.push(item);
  }
  flush();
}
