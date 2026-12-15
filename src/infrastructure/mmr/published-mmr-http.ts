import { createHash } from "node:crypto";
import type { PublishedMmrLookup } from "../../application/lookup-profile-mmr";
import { mmrAliasSearchKey } from "../../domain/mmr-aliases";
import type { MmrRating } from "../../domain/mayhem-mmr";
import type { MmrApex } from "../../domain/mayhem-ranks";
import { CURRENT_MAYHEM_SEASON } from "../../domain/mayhem-seasons";
import type { RiotId } from "../../domain/riot-id";

const INDEX_TTL_MS = 10 * 60 * 1000;
const GENERATION = /^[a-zA-Z0-9_-]+$/;

interface PublishedMmrIndex {
  season: number;
  generation: string;
  buckets?: number[];
  apex?: MmrApex | null;
}

export class HttpPublishedMmr implements PublishedMmrLookup {
  private index: { at: number; data: PublishedMmrIndex } | undefined;

  constructor(
    private readonly base: string,
    private readonly get: typeof fetch = fetch,
    private readonly now = Date.now,
  ) {}

  async find(id: RiotId): Promise<{ rating: MmrRating; apex?: MmrApex | null } | null> {
    const key = mmrAliasSearchKey(id.gameName, id.tagLine);
    if (!key) return null;
    const index = await this.loadIndex();
    if (!index) return null;
    const digest = createHash("sha256").update(key).digest("hex");
    const bucket = Number.parseInt(digest.slice(0, 2), 16);
    if (index.buckets && !index.buckets.includes(bucket)) return null;
    const shard = await this.readJson(
      `/mmr-data/s${index.season}/${index.generation}/${digest.slice(0, 2)}.json`,
    );
    if (!isObject(shard) || !Object.hasOwn(shard, digest)) return null;
    const rating = ratingFrom(shard[digest]);
    return rating ? { rating, apex: index.apex } : null;
  }

  private async loadIndex(): Promise<PublishedMmrIndex | null> {
    if (this.index && this.now() - this.index.at < INDEX_TTL_MS) return this.index.data;
    const raw = await this.readJson(`/mmr-data/s${CURRENT_MAYHEM_SEASON}/index.json`);
    const data = asIndex(raw);
    if (!data) return null;
    this.index = { at: this.now(), data };
    return data;
  }

  private async readJson(pathname: string): Promise<unknown> {
    const response = await this.get(`${this.base.replace(/\/$/, "")}${pathname}`, {
      cache: "no-cache",
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`배포 MMR ${response.status}`);
    return response.json();
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function ratingFrom(row: unknown): MmrRating | null {
  if (!Array.isArray(row) || (row.length !== 3 && row.length !== 4)) return null;
  const [score, games, wins] = row;
  if (typeof score !== "number" || !Number.isSafeInteger(score) || !isCount(games) || !isCount(wins) || wins > games) {
    return null;
  }
  return { score, games, wins };
}

function asApex(value: unknown): MmrApex | null {
  if (!isObject(value) || !isCount(value.challenger) || !isCount(value.grandmaster)) return null;
  return { challenger: value.challenger, grandmaster: value.grandmaster };
}

function asIndex(raw: unknown): PublishedMmrIndex | null {
  if (!isObject(raw) || raw.version !== 1 || raw.shards !== 256 || raw.season !== CURRENT_MAYHEM_SEASON) return null;
  if (typeof raw.generation !== "string" || !GENERATION.test(raw.generation)) return null;
  const apex = raw.apex == null ? undefined : asApex(raw.apex);
  if (raw.apex != null && !apex) return null;
  const buckets = raw.buckets;
  if (buckets != null && !(Array.isArray(buckets) && buckets.every((id) => isCount(id) && id < 256))) return null;
  return {
    season: CURRENT_MAYHEM_SEASON,
    generation: raw.generation,
    ...(buckets && { buckets: buckets.filter((id): id is number => isCount(id)) }),
    ...(apex && { apex }),
  };
}
