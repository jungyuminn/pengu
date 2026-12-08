import type { DatabaseSync } from "node:sqlite";
import type { MatchSample } from "../../domain/collection-match";
import { itemDirection, type Outcome } from "../../domain/build-directions";
import { Style } from "../../domain/item-build-catalog";

type Match = { platform: string; game_id: number };
type Player = Match & { champion: number; win: number; ids: string | null };
export type ChampionOutcomes = Map<number, Map<Style, Outcome>>;
const fields = `p.platform,p.game_id,p.champion,p.win,
  (SELECT group_concat(i.item) FROM items i WHERE (i.platform,i.game_id,i.participant)=
  (p.platform,p.game_id,p.participant) AND i.slot BETWEEN 1 AND 6) AS ids`;
const direction = (p: Player) => itemDirection(p.ids ? p.ids.split(",").map(Number) : []);
const TABLES = `CREATE TABLE IF NOT EXISTS build_done_v2(platform TEXT, game_id INTEGER,
  PRIMARY KEY(platform,game_id)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS build_outcomes_v2(patch TEXT, champion INTEGER, style INTEGER,
  n INTEGER NOT NULL,wins INTEGER NOT NULL, PRIMARY KEY(patch,champion,style)) WITHOUT ROWID`;

function ensureOutcomeTables(db: DatabaseSync): void {
  db.exec(TABLES);
}

export function addMatchOutcomes(db: DatabaseSync, game: MatchSample, patch: string): void {
  ensureOutcomeTables(db);
  if (!db.prepare("INSERT INTO build_done_v2 VALUES(?,?) ON CONFLICT DO NOTHING").run(game.platform, game.gameId).changes) {
    return;
  }
  const add = db.prepare(`INSERT INTO build_outcomes_v2 VALUES(?,?,?,?,?)
    ON CONFLICT(patch,champion,style) DO UPDATE SET n=n+excluded.n,wins=wins+excluded.wins`);
  const sums = new Map<number, Outcome>();
  for (const player of game.players) {
    const ids = player.items.slice(0, 6).filter((id): id is number => typeof id === "number" && id > 0);
    const style = itemDirection(ids);
    const key = player.championId * 16 + style;
    const row = sums.get(key) ?? { n: 0, wins: 0 };
    row.n += 1;
    row.wins += Number(player.win);
    sums.set(key, row);
  }
  for (const [key, row] of sums) add.run(patch, Math.floor(key / 16), key % 16, row.n, row.wins);
}

// Derived cache. Bump this version if itemDirection or its equipment votes change.
// The collector need not restart: publication picks up unmarked games, including late imports.
export function syncBuildOutcomes(db: DatabaseSync, patch: string): void {
  ensureOutcomeTables(db);
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS build_batch(platform TEXT, game_id INTEGER, PRIMARY KEY(platform,game_id)) WITHOUT ROWID`);
  const next = db.prepare(`SELECT platform,game_id FROM matches m WHERE patch=?
    AND (platform,game_id)>(?,?) AND NOT EXISTS (SELECT 1 FROM build_done_v2 d
    WHERE d.platform=m.platform AND d.game_id=m.game_id) ORDER BY platform,game_id LIMIT 2000`);
  const load = db.prepare("INSERT INTO build_batch VALUES(?,?)");
  const players = db.prepare(`SELECT ${fields}
    FROM build_batch b CROSS JOIN players p WHERE p.platform=b.platform AND p.game_id=b.game_id`);
  const mark = db.prepare("INSERT OR IGNORE INTO build_done_v2 VALUES(?,?)");
  const add = db.prepare(`INSERT INTO build_outcomes_v2 VALUES(?,?,?,?,?)
    ON CONFLICT(patch,champion,style) DO UPDATE SET n=n+excluded.n,wins=wins+excluded.wins`);
  let platform = "", id = 0;
  for (;;) {
    const batch = next.all(patch,platform,id) as Match[];
    if (!batch.length) break;
    db.exec("DELETE FROM build_batch");
    for (const m of batch) load.run(m.platform,m.game_id);
    // Expensive item reads and classification run outside the main DB's writer lock.
    const results = new Map<string, Array<[number,Style,number]>>();
    for (const p of players.iterate() as Iterable<Player>) {
      const key = `${p.platform}/${p.game_id}`;
      const rows = results.get(key) ?? [];
      rows.push([p.champion,direction(p),p.win]);
      results.set(key,rows);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      const sums = new Map<number,Outcome>();
      for (const m of batch) {
        if (!mark.run(m.platform,m.game_id).changes) continue;
        for (const [champ,style,win] of results.get(`${m.platform}/${m.game_id}`) ?? []) {
          const key = champ*16+style;
          const s = sums.get(key) ?? {n:0,wins:0};
          s.n++; s.wins+=win; sums.set(key,s);
        }
      }
      for (const [key,s] of sums) add.run(patch,Math.floor(key/16),key%16,s.n,s.wins);
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
    ({platform,game_id:id} = batch[batch.length-1]!);
  }
}

export function readBuildOutcomes(db: DatabaseSync, patch: string, includeLate = true): ChampionOutcomes {
  const byChampion: ChampionOutcomes = new Map();
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='build_outcomes_v2'").get()) return byChampion;
  for (const r of db.prepare("SELECT champion,style,n,wins FROM build_outcomes_v2 WHERE patch=?").all(patch)) {
    const champion = Number(r.champion);
    const group = byChampion.get(champion) ?? new Map<Style,Outcome>();
    group.set(Number(r.style), {n:Number(r.n),wins:Number(r.wins)});
    byChampion.set(champion,group);
  }
  if (!includeLate) return byChampion;
  // Include late arrivals in this exact read snapshot without delaying publication
  // or marking games that the next incremental run still needs to persist.
  const late = db.prepare(`SELECT ${fields} FROM matches m CROSS JOIN players p
    WHERE m.patch=? AND NOT EXISTS (SELECT 1 FROM build_done_v2 d WHERE
    (d.platform,d.game_id)=(m.platform,m.game_id)) AND (p.platform,p.game_id)=(m.platform,m.game_id)`);
  for (const p of late.iterate(patch) as Iterable<Player>) {
    const group = byChampion.get(p.champion) ?? new Map<Style,Outcome>();
    const style = direction(p), s = group.get(style) ?? {n:0,wins:0};
    s.n++; s.wins+=p.win;
    group.set(style,s);
    byChampion.set(p.champion,group);
  }
  return byChampion;
}
