import type { DatabaseSync } from "node:sqlite";
import type { MatchSample } from "../../domain/collection-match";
import type { ChampionBuildRate } from "../../domain/collection-rates";
import { type ChampionOutcomes } from "./sqlite-build-outcomes";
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
// Primary-key order lets us release one champion before reading the next.
const BAG_SQL = `SELECT champion, items, holders FROM rate_champion_bags
  WHERE patch=? ORDER BY champion, items`;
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
const NEXT_SQL = `SELECT platform, game_id FROM matches m
     WHERE patch=? AND (platform,game_id)>(?,?) AND NOT EXISTS
       (SELECT 1 FROM rate_bag_done d WHERE (d.platform,d.game_id)=(m.platform,m.game_id))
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

export function prepareChampionBags(db: DatabaseSync, patch: string): void {
  ensureBagTables(db);
  backfillBagRates(db, patch);
}

export function readChampionBuildRates(db: DatabaseSync, patch: string, outcomes: ChampionOutcomes): ChampionBuildRate[] {
  const rows: ChampionBuildRate[] = [];
  let groups: BagGroup[] = [];
  let current = 0;
  const flush = () => {
    const outcome = outcomes.get(current);
    if (outcome) for (const build of clusterItemBuildGroups(groups, outcome)) rows.push({ champion: current, ...build });
    outcomes.delete(current);
    groups = [];
  };
  for (const row of db.prepare(BAG_SQL).iterate(patch) as Iterable<BagRow>) {
    const champion = Number(row.champion);
    const holders = Number(row.holders);
    const items = normalizeItemBag((row.items ?? "").split(",").map(Number));
    if (!Number.isInteger(champion) || champion <= 0 || !Number.isInteger(holders) || holders <= 0) continue;
    if (items.length < ITEM_BUILD_MIN_ITEMS) continue;
    if (champion !== current) {
      flush();
      current = champion;
    }
    groups.push({ items, n: holders });
  }
  flush();
  for (const [champion, result] of outcomes) {
    for (const build of clusterItemBuildGroups([], result)) rows.push({ champion, ...build });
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
  let platform = "", gameId = 0;
  for (;;) {
    const rows = [...next.iterate(patch, platform, gameId)];
    if (!rows.length) return;
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const row of rows) {
        if (!row.platform || !Number.isInteger(Number(row.game_id))) continue;
        insert.run(row.platform, Number(row.game_id));
      }
      db.exec(`DELETE FROM bag_chunk WHERE EXISTS(SELECT 1 FROM rate_bag_done d WHERE
        (d.platform,d.game_id)=(bag_chunk.platform,bag_chunk.game_id))`);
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
