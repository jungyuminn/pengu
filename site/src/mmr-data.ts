import { latestMmrSeason, type MmrApex, type MmrRecord, type MmrSeason } from "./mmr.js";

export interface MmrIndex {
  version: 1;
  season: MmrSeason;
  shards: 256;
  generation: string;
  updatedAt: string;
  players: number;
  games?: number;
  ratedPlayers?: number;
  buckets?: number[];
  apex?: MmrApex;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isApex(value: unknown): value is MmrApex {
  return isObject(value) && isCount(value.challenger) && isCount(value.grandmaster)
    && value.challenger >= value.grandmaster;
}

function isIndex(value: unknown, season: MmrSeason): value is MmrIndex {
  return isObject(value) && value.version === 1 && value.shards === 256 && value.season === season
    && typeof value.generation === "string" && /^[a-zA-Z0-9_-]+$/.test(value.generation)
    && typeof value.updatedAt === "string" && isCount(value.players)
    && (value.games === undefined || isCount(value.games))
    && (value.ratedPlayers === undefined || isCount(value.ratedPlayers))
    && (value.apex === undefined || isApex(value.apex))
    && (value.buckets === undefined || (Array.isArray(value.buckets)
      && value.buckets.every((id) => isCount(id) && id < 256)));
}

const requestOptions: RequestInit = { mode: "same-origin", redirect: "error", cache: "no-cache" };

export async function fetchMmrIndex(season: MmrSeason = latestMmrSeason): Promise<MmrIndex> {
  const response = await fetch(`/mmr-data/s${season}/index.json`, requestOptions);
  if (!response.ok) throw new Error(`MMR index: ${response.status}`);
  const index: unknown = await response.json();
  if (!isIndex(index, season)) throw new Error("Invalid MMR index");
  return index;
}

function recordFrom(score: unknown, games: unknown, wins: unknown, icon?: unknown): MmrRecord {
  if (typeof score !== "number" || !Number.isSafeInteger(score) || !isCount(games) || !isCount(wins) || wins > games) {
    throw new Error("Invalid MMR score or record");
  }
  if (icon === undefined) return { score, games, wins };
  if (typeof icon !== "number" || !Number.isInteger(icon) || icon < 0) throw new Error("Invalid MMR record");
  return { score, games, wins, profileIconId: icon };
}

export async function findMmr(index: MmrIndex, normalizedId: string, signal?: AbortSignal): Promise<MmrRecord | null> {
  if (index.players === 0) return null;
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizedId));
  const hash = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  const prefix = hash.slice(0, 2);
  if (index.buckets && !index.buckets.includes(parseInt(prefix, 16))) return null;

  const response = await fetch(`/mmr-data/s${index.season}/${index.generation}/${prefix}.json`, { ...requestOptions, signal });
  if (response.status === 404 && index.buckets === undefined) return null;
  if (!response.ok) throw new Error(`MMR shard: ${response.status}`);
  const shard: unknown = await response.json();
  if (!isObject(shard)) throw new Error("Invalid MMR shard");
  if (!Object.hasOwn(shard, hash)) return null;
  const row = shard[hash];
  if (!Array.isArray(row) || (row.length !== 3 && row.length !== 4)) throw new Error("Invalid MMR record");
  return recordFrom(row[0], row[1], row[2], row[3]);
}

export type MmrLookupResult =
  | { state: "found"; record: MmrRecord }
  | { state: "missing" | "pending" | "unavailable" };

export async function requestMmrLookup(
  { season, generation }: MmrIndex, riotId: string, signal?: AbortSignal,
): Promise<MmrLookupResult> {
  const response = await fetch("/api/mmr/lookup", {
    ...requestOptions, method: "POST", cache: "no-store", signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ riotId, season, generation }),
  });
  const data: unknown = await response.json();
  if (isObject(data)) {
    if (response.status === 200 && data.state === "found") {
      return { state: "found", record: recordFrom(data.score, data.games, data.wins) };
    }
    if (response.status === 200 && data.state === "missing") return { state: "missing" };
    if (response.status === 202 && data.state === "pending") return { state: "pending" };
    if (response.status === 503 && data.state === "unavailable") return { state: "unavailable" };
  }
  throw new Error(`Invalid MMR lookup response: ${response.status}`);
}
