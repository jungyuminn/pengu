import { mmrAliasSearchKey } from "../domain/mmr-aliases";
import type { MmrRating } from "../domain/mayhem-mmr";
import { tierForScore, type MmrApex } from "../domain/mayhem-ranks";
import type { RiotId } from "../domain/riot-id";

const STALE_MS = 10 * 60 * 1000;
const ERROR_BACKOFF_MS = 60_000;

export interface ProfileMmr extends MmrRating {
  tier: string;
}

export interface PublishedMmrLookup {
  find(id: RiotId): Promise<{ rating: MmrRating; apex?: MmrApex | null } | null>;
}

export class LookupProfileMmr {
  private readonly cache = new Map<string, { value: ProfileMmr | null; at: number }>();
  private readonly inflight = new Map<string, Promise<ProfileMmr | null>>();
  private readonly retryAfter = new Map<string, number>();

  constructor(
    private readonly source: PublishedMmrLookup,
    private readonly now = Date.now,
  ) {}

  peek(id: RiotId | null | undefined): ProfileMmr | null | undefined {
    const key = searchKey(id);
    if (!key) return null;
    return this.cache.get(key)?.value;
  }

  needsRefresh(id: RiotId | null | undefined): boolean {
    const key = searchKey(id);
    if (!key || this.inflight.has(key)) return false;
    if ((this.retryAfter.get(key) ?? 0) > this.now()) return false;
    const row = this.cache.get(key);
    return !row || this.now() - row.at >= STALE_MS;
  }

  async refresh(id: RiotId): Promise<boolean> {
    const key = searchKey(id);
    if (!key) return false;
    const before = this.cache.get(key)?.value;
    const pending = this.inflight.get(key);
    if (pending) return !sameMmr(before, await pending);
    if (!this.needsRefresh(id)) return false;
    return !sameMmr(before, await this.load(id, key));
  }

  private load(id: RiotId, key: string): Promise<ProfileMmr | null> {
    const run = this.fetch(id, key);
    this.inflight.set(key, run);
    return run.finally(() => {
      if (this.inflight.get(key) === run) this.inflight.delete(key);
    });
  }

  private async fetch(id: RiotId, key: string): Promise<ProfileMmr | null> {
    try {
      const found = await this.source.find(id);
      const next = found
        ? { ...found.rating, tier: tierForScore(found.rating.score, found.apex) }
        : null;
      this.cache.set(key, { value: next, at: this.now() });
      this.retryAfter.delete(key);
      return next;
    } catch {
      this.retryAfter.set(key, this.now() + ERROR_BACKOFF_MS);
      return this.cache.get(key)?.value ?? null;
    }
  }
}

function searchKey(id: RiotId | null | undefined): string | undefined {
  return id ? mmrAliasSearchKey(id.gameName, id.tagLine) : undefined;
}

function sameMmr(left: ProfileMmr | null | undefined, right: ProfileMmr | null): boolean {
  const a = left ?? null;
  if (a === right) return true;
  if (!a || !right) return false;
  return a.score === right.score && a.games === right.games && a.wins === right.wins && a.tier === right.tier;
}
