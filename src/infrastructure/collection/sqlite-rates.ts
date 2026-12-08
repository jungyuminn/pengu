import type { DatabaseSync } from "node:sqlite";
import { newestPatch, type MatchSample } from "../../domain/collection-match";
import type { CollectionRates } from "../../domain/collection-rates";
import { canonicalSpellPair } from "../../domain/summoner-spell";
import { timed } from "./collect-timings";
import { addMatchBags } from "./sqlite-item-bags";
import { addMatchOutcomes } from "./sqlite-build-outcomes";

type SqlCount = {
  champion?: number;
  augment?: number;
  appearances?: number;
  holders?: number;
  wins?: number;
  games?: number;
  matches?: number;
  patch?: string;
  spell_a?: number;
  spell_b?: number;
  item?: number;
};

export const RATE_TABLES = `
  CREATE TABLE IF NOT EXISTS rate_patches(patch TEXT PRIMARY KEY, games INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS rate_champions(
    patch TEXT NOT NULL, champion INTEGER NOT NULL, appearances INTEGER NOT NULL, wins INTEGER NOT NULL,
    PRIMARY KEY(patch, champion)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS rate_augments(
    patch TEXT NOT NULL, augment INTEGER NOT NULL, holders INTEGER NOT NULL, wins INTEGER NOT NULL,
    matches INTEGER NOT NULL,
    PRIMARY KEY(patch, augment)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS rate_champion_augments(
    patch TEXT NOT NULL, champion INTEGER NOT NULL, augment INTEGER NOT NULL,
    holders INTEGER NOT NULL, wins INTEGER NOT NULL, matches INTEGER NOT NULL,
    PRIMARY KEY(patch, champion, augment)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS rate_champion_spells(
    patch TEXT NOT NULL, champion INTEGER NOT NULL, spell_a INTEGER NOT NULL, spell_b INTEGER NOT NULL,
    holders INTEGER NOT NULL,
    PRIMARY KEY(patch, champion, spell_a, spell_b)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS rate_champion_items(
    patch TEXT NOT NULL, champion INTEGER NOT NULL, item INTEGER NOT NULL, holders INTEGER NOT NULL,
    PRIMARY KEY(patch, champion, item)) WITHOUT ROWID;`;

export function hasRateTables(db: DatabaseSync): boolean {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='rate_patches'").get())
    && Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='rate_champions'").get())
    && Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='rate_augments'").get())
    && Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='rate_champion_augments'").get());
}

export function hasMatchClusters(db: DatabaseSync): boolean {
  return columnNames(db, "rate_augments").includes("matches")
    && columnNames(db, "rate_champion_augments").includes("matches");
}

export function hasSpellRates(db: DatabaseSync): boolean {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='rate_champion_spells'").get());
}

export function hasItemRates(db: DatabaseSync): boolean {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='rate_champion_items'").get());
}

export function dropTrioRates(db: DatabaseSync): void {
  db.exec("DROP TABLE IF EXISTS rate_champion_trios");
}

function columnNames(db: DatabaseSync, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name);
}

export function backfillRates(db: DatabaseSync): void {
  db.exec(RATE_TABLES);
  db.exec(`DELETE FROM rate_patches; DELETE FROM rate_champions;
    DELETE FROM rate_augments; DELETE FROM rate_champion_augments;
    DELETE FROM rate_champion_spells; DELETE FROM rate_champion_items`);
  db.exec("INSERT INTO rate_patches(patch, games) SELECT patch, COUNT(*) FROM matches GROUP BY patch");
  db.exec(`INSERT INTO rate_champions(patch, champion, appearances, wins)
    SELECT patch, champion, COUNT(*), SUM(win) FROM players
    JOIN matches USING(platform,game_id) GROUP BY patch, champion`);
  db.exec(`INSERT INTO rate_augments(patch, augment, holders, wins, matches)
    SELECT patch, augment, COUNT(*), SUM(win), COUNT(DISTINCT platform || char(0) || game_id) FROM (
      SELECT DISTINCT m.patch, a.platform, a.game_id, a.participant, a.augment, p.win AS win
      FROM augments a JOIN players p USING(platform,game_id,participant)
      JOIN matches m USING(platform,game_id)
    ) GROUP BY patch, augment`);
  db.exec(`INSERT INTO rate_champion_augments(patch, champion, augment, holders, wins, matches)
    SELECT patch, champion, augment, COUNT(*), SUM(win), COUNT(DISTINCT platform || char(0) || game_id) FROM (
      SELECT DISTINCT m.patch, p.platform, p.game_id, p.participant, p.champion, a.augment, p.win AS win
      FROM augments a JOIN players p USING(platform,game_id,participant)
      JOIN matches m USING(platform,game_id)
    ) GROUP BY patch, champion, augment`);
  backfillSpellRates(db);
  backfillItemRates(db);
}

export function backfillSpellRates(db: DatabaseSync): void {
  db.exec(RATE_TABLES);
  if (!Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='spells'").get())) return;
  db.exec("DELETE FROM rate_champion_spells");
  db.exec(`INSERT INTO rate_champion_spells(patch, champion, spell_a, spell_b, holders)
    SELECT patch, champion,
      CASE WHEN a.spell <= b.spell THEN a.spell ELSE b.spell END,
      CASE WHEN a.spell <= b.spell THEN b.spell ELSE a.spell END,
      COUNT(*)
    FROM players p
    JOIN matches m USING(platform, game_id)
    JOIN spells a ON a.platform = p.platform AND a.game_id = p.game_id AND a.participant = p.participant AND a.slot = 1
    JOIN spells b ON b.platform = p.platform AND b.game_id = p.game_id AND b.participant = p.participant AND b.slot = 2
    GROUP BY patch, champion,
      CASE WHEN a.spell <= b.spell THEN a.spell ELSE b.spell END,
      CASE WHEN a.spell <= b.spell THEN b.spell ELSE a.spell END`);
}

export function backfillItemRates(db: DatabaseSync): void {
  db.exec(RATE_TABLES);
  if (!Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='items'").get())) return;
  db.exec("DELETE FROM rate_champion_items");
  db.exec(`INSERT INTO rate_champion_items(patch, champion, item, holders)
    SELECT patch, champion, item, COUNT(*) FROM (
      SELECT DISTINCT m.patch, p.platform, p.game_id, p.participant, p.champion, i.item
      FROM items i JOIN players p USING(platform, game_id, participant)
      JOIN matches m USING(platform, game_id)
      WHERE i.slot BETWEEN 1 AND 6
    ) GROUP BY patch, champion, item`);
}

export function backfillMatchClusters(db: DatabaseSync): void {
  db.exec(RATE_TABLES);
  if (!columnNames(db, "rate_augments").includes("matches")) {
    db.exec("ALTER TABLE rate_augments ADD COLUMN matches INTEGER NOT NULL DEFAULT 0");
  }
  if (!columnNames(db, "rate_champion_augments").includes("matches")) {
    db.exec("ALTER TABLE rate_champion_augments ADD COLUMN matches INTEGER NOT NULL DEFAULT 0");
  }
  db.exec(`CREATE TEMP TABLE tmp_aug_matches(patch TEXT NOT NULL, augment INTEGER NOT NULL, games INTEGER NOT NULL,
    PRIMARY KEY(patch, augment))`);
  db.exec(`INSERT INTO tmp_aug_matches(patch, augment, games)
    SELECT patch, augment, COUNT(*) FROM (
      SELECT DISTINCT m.patch, a.platform, a.game_id, a.augment
      FROM augments a JOIN matches m USING(platform, game_id)
    ) GROUP BY patch, augment`);
  db.exec(`UPDATE rate_augments SET matches = COALESCE((
    SELECT games FROM tmp_aug_matches t WHERE t.patch = rate_augments.patch AND t.augment = rate_augments.augment
  ), 0)`);
  db.exec("DROP TABLE tmp_aug_matches");
  db.exec(`CREATE TEMP TABLE tmp_pair_matches(
    patch TEXT NOT NULL, champion INTEGER NOT NULL, augment INTEGER NOT NULL, games INTEGER NOT NULL,
    PRIMARY KEY(patch, champion, augment))`);
  db.exec(`INSERT INTO tmp_pair_matches(patch, champion, augment, games)
    SELECT patch, champion, augment, COUNT(*) FROM (
      SELECT DISTINCT m.patch, p.platform, p.game_id, p.champion, a.augment
      FROM augments a JOIN players p USING(platform, game_id, participant)
      JOIN matches m USING(platform, game_id)
    ) GROUP BY patch, champion, augment`);
  db.exec(`UPDATE rate_champion_augments SET matches = COALESCE((
    SELECT games FROM tmp_pair_matches t
    WHERE t.patch = rate_champion_augments.patch AND t.champion = rate_champion_augments.champion
      AND t.augment = rate_champion_augments.augment
  ), 0)`);
  db.exec("DROP TABLE tmp_pair_matches");
}

export function addMatchRates(db: DatabaseSync, game: MatchSample, patch: string): void {
  db.prepare(
    "INSERT INTO rate_patches(patch, games) VALUES(?,1) ON CONFLICT(patch) DO UPDATE SET games=games+1",
  ).run(patch);
  const champion = db.prepare(`INSERT INTO rate_champions(patch, champion, appearances, wins) VALUES(?,?,1,?)
    ON CONFLICT(patch, champion) DO UPDATE SET appearances=appearances+1, wins=wins+excluded.wins`);
  const augment = db.prepare(
    `INSERT INTO rate_augments(patch, augment, holders, wins, matches) VALUES(?,?,?,?,1)
    ON CONFLICT(patch, augment) DO UPDATE SET
      holders=holders+excluded.holders, wins=wins+excluded.wins, matches=matches+1`,
  );
  const pair = db.prepare(
    `INSERT INTO rate_champion_augments(patch, champion, augment, holders, wins, matches) VALUES(?,?,?,?,?,1)
    ON CONFLICT(patch, champion, augment) DO UPDATE SET
      holders=holders+excluded.holders, wins=wins+excluded.wins, matches=matches+1`,
  );
  const spells = db.prepare(
    `INSERT INTO rate_champion_spells(patch, champion, spell_a, spell_b, holders) VALUES(?,?,?,?,1)
    ON CONFLICT(patch, champion, spell_a, spell_b) DO UPDATE SET holders=holders+1`,
  );
  const items = db.prepare(
    `INSERT INTO rate_champion_items(patch, champion, item, holders) VALUES(?,?,?,1)
    ON CONFLICT(patch, champion, item) DO UPDATE SET holders=holders+1`,
  );
  const augmentHolders = new Map<number, { holders: number; wins: number }>();
  const pairHolders = new Map<string, { champion: number; augment: number; holders: number; wins: number }>();
  for (const p of game.players) {
    const win = Number(p.win);
    champion.run(patch, p.championId, win);
    const seen = new Set<number>();
    for (const id of p.augments) {
      if (id === null || seen.has(id)) continue;
      seen.add(id);
      const row = augmentHolders.get(id) ?? { holders: 0, wins: 0 };
      row.holders += 1;
      row.wins += win;
      augmentHolders.set(id, row);
      const key = `${p.championId}:${id}`;
      const linked = pairHolders.get(key) ?? { champion: p.championId, augment: id, holders: 0, wins: 0 };
      linked.holders += 1;
      linked.wins += win;
      pairHolders.set(key, linked);
    }
    const left = p.spells[0];
    const right = p.spells[1];
    if (left != null && right != null) {
      const [spellA, spellB] = canonicalSpellPair(left, right);
      spells.run(patch, p.championId, spellA, spellB);
    }
    const held = new Set<number>();
    p.items.forEach((id, index) => {
      if (index >= 6 || id == null || held.has(id)) return;
      held.add(id);
      items.run(patch, p.championId, id);
    });
  }
  for (const [id, row] of augmentHolders) {
    augment.run(patch, id, row.holders, row.wins);
  }
  for (const row of pairHolders.values()) {
    pair.run(patch, row.champion, row.augment, row.holders, row.wins);
  }
  timed("sqlite-bags", () => addMatchBags(db, game, patch));
  timed("sqlite-outcomes", () => addMatchOutcomes(db, game, patch));
}

export function latestPatch(db: DatabaseSync): string | null {
  const rows = db.prepare("SELECT patch FROM rate_patches WHERE games > 0").all() as SqlCount[];
  return newestPatch(rows.map((row) => row.patch));
}

export function patchCounts(db: DatabaseSync) {
  return db.prepare("SELECT patch, games FROM rate_patches ORDER BY patch").all();
}

export function readRates(db: DatabaseSync, patch: string): CollectionRates {
  const games = Number(
    (db.prepare("SELECT games FROM rate_patches WHERE patch=?").get(patch) as SqlCount | undefined)?.games ?? 0,
  );
  return {
    patch,
    games,
    champions: (db.prepare(
      "SELECT champion, appearances, wins FROM rate_champions WHERE patch=? ORDER BY champion",
    ).all(patch) as SqlCount[]).map((row) => ({
      champion: Number(row.champion),
      appearances: Number(row.appearances),
      wins: Number(row.wins),
    })),
    augments: (db.prepare(
      "SELECT augment, holders, wins, matches FROM rate_augments WHERE patch=? ORDER BY augment",
    ).all(patch) as SqlCount[]).map((row) => ({
      augment: Number(row.augment),
      holders: Number(row.holders),
      wins: Number(row.wins),
      matches: Number(row.matches),
    })),
    championAugments: (db.prepare(
      "SELECT champion, augment, holders, wins, matches FROM rate_champion_augments WHERE patch=? ORDER BY champion, augment",
    ).all(patch) as SqlCount[]).map((row) => ({
      champion: Number(row.champion),
      augment: Number(row.augment),
      holders: Number(row.holders),
      wins: Number(row.wins),
      matches: Number(row.matches),
    })),
    championSpells: hasSpellRates(db)
      ? (db.prepare(
        "SELECT champion, spell_a, spell_b, holders FROM rate_champion_spells WHERE patch=? ORDER BY champion, spell_a, spell_b",
      ).all(patch) as SqlCount[]).map((row) => ({
        champion: Number(row.champion),
        spellA: Number(row.spell_a),
        spellB: Number(row.spell_b),
        holders: Number(row.holders),
      }))
      : [],
    championItems: hasItemRates(db)
      ? (db.prepare(
        "SELECT champion, item, holders FROM rate_champion_items WHERE patch=? ORDER BY champion, item",
      ).all(patch) as SqlCount[]).map((row) => ({
        champion: Number(row.champion),
        item: Number(row.item),
        holders: Number(row.holders),
      }))
      : [],
  };
}