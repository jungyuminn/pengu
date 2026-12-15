import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { remapMmrAccount } from "../../domain/mmr-account-links";
import { mmrAliasSearchKey } from "../../domain/mmr-aliases";
import type { MmrRating } from "../../domain/mayhem-mmr";
import { profileIconId } from "../../domain/profile-icon";
import type { MayhemSeason } from "../../domain/mayhem-seasons";
import { challengerRows, ladderCuts, rankLadder } from "./mmr-challenger";

export function publishedMmrRow(rating: MmrRating, icon?: number | null): number[] {
  return icon == null ? [rating.score, rating.games, rating.wins] : [rating.score, rating.games, rating.wins, icon];
}

export function currentMmrNames(db: DatabaseSync) {
  const newest = new Map<string, { game: number; ref: string | null; icon: number | null }>();
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='mmr_aliases'").get()) return newest;
  for (const row of db.prepare("SELECT * FROM mmr_aliases").iterate()) {
    const key = mmrAliasSearchKey(row.game_name, row.tag_line);
    if (!key) continue;
    const previous = newest.get(key), game = Number(row.game_id);
    const icon = profileIconId(row.profile_icon);
    if (!previous || game > previous.game) newest.set(key, { game, ref: String(row.account_ref), icon });
    else if (game === previous.game && previous.ref !== row.account_ref) previous.ref = null;
  }
  return newest;
}

export function writeSeason(dir: string, generation: string, season: MayhemSeason, updatedAt: string,
  ratings: Map<string, MmrRating>, names: ReturnType<typeof currentMmrNames>, privateDb: DatabaseSync,
  canonical: ReadonlyMap<string, string> = new Map()) {
  mkdirSync(dir, { recursive: true });
  let appearances = 0, players = 0;
  const insert = privateDb.prepare("INSERT INTO ratings(account_ref,season,score,games,wins) VALUES (?,?,?,?,?)");
  // Sorted inserts avoid random disk writes for the multi-million-account private index.
  for (const ref of [...ratings.keys()].sort()) {
    const r = ratings.get(ref)!;
    insert.run(ref, season, r.score, r.games, r.wins);
    appearances += r.games;
  }
  for (const [from, to] of canonical) {
    const r = ratings.get(to);
    if (!r || ratings.has(from)) continue;
    insert.run(from, season, r.score, r.games, r.wins);
  }
  const labels = new Map<string, string>();
  const icons = new Map<string, number>();
  const shards: Record<string, number[]>[] = Array.from({ length: 256 }, () => ({}));
  for (const [id, { ref, icon }] of names) {
    const account = ref && remapMmrAccount(ref, canonical);
    const r = account && ratings.get(account);
    if (!r || !account) continue;
    if (!labels.has(account)) labels.set(account, id);
    if (icon != null && !icons.has(account)) icons.set(account, icon);
    const digest = createHash("sha256").update(id).digest("hex");
    shards[parseInt(digest.slice(0, 2), 16)][digest] = publishedMmrRow(r, icon);
    players++;
  }
  const buckets: number[] = [];
  for (const [i, shard] of shards.entries()) {
    if (!Object.keys(shard).length) continue;
    buckets.push(i);
    writeFileSync(join(dir, `${i.toString(16).padStart(2, "0")}.json`), JSON.stringify(shard));
  }
  const ranked = rankLadder(ratings);
  const apex = ladderCuts(ranked);
  writeFileSync(join(dir, "challenger.json"), JSON.stringify(challengerRows(ranked, labels, icons)));
  const index = { version: 1 as const, generation, season, shards: 256 as const, players,
    ratedPlayers: ratings.size, games: appearances / 10, updatedAt, buckets, ...(apex && { apex }) };
  writeFileSync(join(dir, "index.json"), JSON.stringify(index));
  return index;
}
