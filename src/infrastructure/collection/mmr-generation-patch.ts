import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { remapMmrAccount } from "../../domain/mmr-account-links";
import { ratingFromSkill, type MmrSkill } from "../../domain/mayhem-mmr";
import { GRANDMASTER_SIZE } from "../../domain/mayhem-ranks";
import type { MayhemSeason } from "../../domain/mayhem-seasons";
import { challengerRows, ladderCuts } from "./mmr-challenger";
import type { MmrCheckpoint } from "./mmr-checkpoint";
import { publishedMmrRow, type currentMmrNames } from "./mmr-season-files";

type Names = ReturnType<typeof currentMmrNames>;

export function copySeasonRelease(fromDir: string, toDir: string): void {
  cpSync(fromDir, toDir, { recursive: true });
}

export function copyPrivateRatings(fromFile: string, toFile: string): void {
  copyFileSync(fromFile, toFile);
}

export function retargetSeasonIndex(dir: string, generation: string, updatedAt: string) {
  const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
  index.generation = generation;
  index.updatedAt = updatedAt;
  writeFileSync(join(dir, "index.json"), JSON.stringify(index));
  return index;
}

export function patchSeasonRelease(
  dir: string,
  generation: string,
  season: MayhemSeason,
  updatedAt: string,
  names: Names,
  privateDb: DatabaseSync,
  checkpoint: MmrCheckpoint,
  touched: Map<string, MmrSkill>,
  applied: number,
  canonical: ReadonlyMap<string, string>,
) {
  const prev = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
  const exists = privateDb.prepare("SELECT 1 FROM ratings WHERE account_ref=? AND season=?");
  const upsert = privateDb.prepare(
    `INSERT INTO ratings(account_ref,season,score,games,wins) VALUES(?,?,?,?,?)
     ON CONFLICT(account_ref, season) DO UPDATE SET
       score=excluded.score, games=excluded.games, wins=excluded.wins`,
  );
  let newRated = 0;
  const write = (ref: string, skill: MmrSkill) => {
    if (!exists.get(ref, season)) newRated++;
    const rating = ratingFromSkill(skill);
    upsert.run(ref, season, rating.score, rating.games, rating.wins);
  };
  for (const [ref, skill] of touched) write(ref, skill);
  for (const [from, to] of canonical) {
    const skill = touched.get(to);
    if (!skill || touched.has(from)) continue;
    write(from, skill);
  }
  const buckets = new Set<number>(Array.isArray(prev.buckets) ? prev.buckets : []);
  const dirty = new Map<number, Record<string, number[]>>();
  const shardOf = (i: number) => {
    const hit = dirty.get(i);
    if (hit) return hit;
    const file = join(dir, `${i.toString(16).padStart(2, "0")}.json`);
    const data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Record<string, number[]> : {};
    dirty.set(i, data);
    return data;
  };
  let players = Number(prev.players) || 0;
  const labels = new Map<string, string>();
  const icons = new Map<string, number>();
  for (const [id, { ref, icon }] of names) {
    const account = ref && remapMmrAccount(ref, canonical);
    if (!account) continue;
    if (!labels.has(account)) labels.set(account, id);
    if (icon != null && !icons.has(account)) icons.set(account, icon);
    if (!touched.has(account)) continue;
    const rating = ratingFromSkill(touched.get(account)!);
    const digest = createHash("sha256").update(id).digest("hex");
    const i = parseInt(digest.slice(0, 2), 16);
    const shard = shardOf(i);
    if (!Object.prototype.hasOwnProperty.call(shard, digest)) players++;
    shard[digest] = publishedMmrRow(rating, icon);
    buckets.add(i);
  }
  for (const [i, shard] of dirty) {
    writeFileSync(join(dir, `${i.toString(16).padStart(2, "0")}.json`), JSON.stringify(shard));
  }
  const ranked = checkpoint.topLadder(season, GRANDMASTER_SIZE);
  const apex = ladderCuts(ranked);
  writeFileSync(join(dir, "challenger.json"), JSON.stringify(challengerRows(ranked, labels, icons)));
  const index = {
    version: 1 as const,
    generation,
    season,
    shards: 256 as const,
    players,
    ratedPlayers: Number(prev.ratedPlayers || 0) + newRated,
    games: Number(prev.games || 0) + applied,
    updatedAt,
    buckets: [...buckets].sort((a, b) => a - b),
    ...(apex && { apex }),
  };
  writeFileSync(join(dir, "index.json"), JSON.stringify(index));
  return index;
}
