import { setTimeout as wait } from "node:timers/promises";
import { isScopePuuid } from "../../domain/collection-scope";
import { observedRiotId } from "../../domain/mmr-aliases";
import { profileIconId } from "../../domain/profile-icon";
import { parseRiotId, riotIdKey, type RiotId } from "../../domain/riot-id";
import { readLockfile, type Lockfile } from "../lcu/lockfile";
import { LcuHttpError, lcuRequest } from "../lcu/request";
import { accountRef } from "./lcu-sample";
import { currentGeneration, ResolverStore, seasonResults, type Resolution } from "./mmr-resolver-store";

export function retryAfterMs(header: string | null | undefined, now = Date.now()) {
  const value = header?.trim() ?? "";
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : 60_000;
}

export function resolverRiotId(raw: string): RiotId {
  const id = observedRiotId(parseRiotId(raw));
  if (!id) throw new Error("올바른 Riot ID(닉네임#태그)가 필요합니다.");
  return id;
}

function identity(raw: unknown) {
  if (Array.isArray(raw)) raw = raw.length === 1 ? raw[0] : null;
  const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : null;
  const id = observedRiotId(row && "alias" in row ? row.alias : row);
  const puuid = row?.puuid;
  if (!row || !id || typeof puuid !== "string" || !isScopePuuid(puuid.trim()) || /^0(?:-?0)*$/.test(puuid.trim())) {
    throw new Error("LCU가 완전한 현재 계정 정보를 반환하지 않았습니다.");
  }
  const alias = row.alias && typeof row.alias === "object" ? row.alias as Record<string, unknown> : null;
  return {
    id,
    ref: accountRef(puuid.trim()),
    profileIconId: profileIconId(row.profileIconId ?? row.profileIcon ?? alias?.profileIconId ?? alias?.profileIcon),
  };
}

export class LocalMmrResolver {
  private unavailableUntil = 0;
  constructor(
    private readonly root: string,
    private readonly store: ResolverStore,
    private readonly lock = readLockfile,
    private readonly request = lcuRequest<unknown>,
  ) {}

  async online() {
    // Lockfile/process discovery is local: no idle HTTPS probes to Riot.
    return Date.now() >= this.unavailableUntil && Boolean(await this.lock());
  }

  private async read(lock: Lockfile, path: string, signal: AbortSignal, post?: RiotId) {
    const deadline = Date.now() + 2_500;
    for (;;) {
      signal.throwIfAborted();
      const delay = this.store.reserve(), now = Date.now();
      if (!delay) break;
      if (now + delay > deadline) {
        this.unavailableUntil = Math.max(this.unavailableUntil, now + delay);
        throw new Error("LCU 요청 예산 사용 중입니다.");
      }
      await wait(Math.max(10, delay), undefined, { signal });
    }
    try {
      return await this.request(lock, path, { timeoutMs: 6_000, ...(post && { method: "POST", body: post }) });
    } catch (error) {
      if (error instanceof LcuHttpError && error.status === 429) {
        const until = Date.now() + retryAfterMs(error.retryAfter);
        this.unavailableUntil = Math.max(this.unavailableUntil, until);
        this.store.blockUntil(until);
      }
      throw error;
    }
  }

  async resolve(raw: string, generation: string | null, signal: AbortSignal,
    onVerified?: (inCollection: boolean) => void): Promise<Resolution> {
    try {
      signal.throwIfAborted();
      if (Date.now() < this.unavailableUntil) return { state: "retry" };
      const requested = resolverRiotId(raw);
      const lock = await this.lock();
      if (!lock) return { state: "retry" };
      let response: unknown;
      try {
        // The general lookupAlias helper falls back to displayName and conflates
        // malformed results with 404. Neither is sufficient to publish a rating.
        const query = new URLSearchParams({ gameName: requested.gameName, tagLine: requested.tagLine });
        const path = "/lol-summoner/v1/alias/lookup";
        response = await this.read(lock, `${path}?${query}`, signal).catch(error => {
          if (!(error instanceof LcuHttpError) || error.status !== 405) throw error;
          // Older clients expose the same operation as POST. Reserve a new slot.
          return this.read(lock, path, signal, requested);
        });
      } catch (error) {
        if (!(error instanceof LcuHttpError) || error.status !== 404) throw error;
        // During login the summoner service can itself be unavailable (also 404).
        // Only a negative lookup from a functioning, logged-in client is final.
        identity(await this.read(lock, "/lol-summoner/v1/current-summoner", signal));
        signal.throwIfAborted();
        return { state: "missing" };
      }
      signal.throwIfAborted();
      const live = identity(response);
      if (riotIdKey(requested) !== riotIdKey(live.id)) return { state: "retry" };
      const linked = this.store.promote(live.ref, live.id, live.profileIconId);
      onVerified?.(linked);
      // Local --link can promote an alias before the first snapshot is available.
      const results = seasonResults(this.root, generation ?? currentGeneration(this.root), live.ref);
      if (!Object.keys(results).length) return { state: "missing" };
      return linked ? { state: "found", results } : { state: "retry" };
    } catch {
      if (!signal.aborted) this.unavailableUntil = Math.max(this.unavailableUntil, Date.now() + 30_000);
      return { state: "retry" };
    }
  }
}
