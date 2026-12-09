import { setTimeout as wait } from "timers/promises";
import { FALLBACK_SCOPE_INTERVAL_MS } from "../../domain/collection-scope";
import { readLockfile } from "../lcu/lockfile";
import { summonerName, type LcuSummoner } from "../lcu/match-mapper";
import { LcuHttpError, lcuRequest } from "../lcu/request";
import { recordMs, timedAsync } from "./collect-timings";

const RETRY_WAIT_MS = 5_000;
const RETRY_WAIT_MAX_MS = 60_000;

export interface RequestBudget {
  reserveRequest(minIntervalMs?: number): number;
  blockUntil(time: number): void;
  relaxInterval?(ms: number): boolean;
}

export async function connectCollectionLcu(budget: RequestBudget, checkScope?: () => Promise<void>, signal?: AbortSignal) {
  let lock = await readLockfile();
  if (!lock) throw new Error("로그인한 리그 클라이언트가 필요합니다.");
  const read = async (path: string): Promise<unknown> => {
    let retry = 0;
    for (;;) {
      await checkScope?.();
      signal?.throwIfAborted();
      const delay = budget.reserveRequest();
      if (delay > 0) {
        recordMs("lcu-wait", delay);
        await wait(delay, undefined, { signal });
        continue;
      }
      if (!lock) {
        await pause(retry++, signal);
        lock = await readLockfile();
        continue;
      }
      const live = lock;
      try {
        const result = await timedAsync(lcuBucket(path), () => lcuRequest<unknown>(live, path, { timeoutMs: 15_000 }));
        await checkScope?.();
        return result;
      } catch (error) {
        if (error instanceof LcuHttpError && error.status === 429) {
          const now = Date.now();
          const header = error.retryAfter?.trim();
          const until = header && /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header ?? "");
          budget.blockUntil(Number.isFinite(until) && until > now ? until : now + 60_000);
          if (budget.relaxInterval?.(FALLBACK_SCOPE_INTERVAL_MS)) continue;
        }
        if (error instanceof SyntaxError) throw new Error("LCU 응답이 올바른 JSON 형식이 아닙니다.");
        if (!isTransientLcu(error)) throw error;
        console.error(`클라이언트가 응답하지 않아 ${Math.round(retryWait(retry) / 1000)}초 후 다시 시도합니다.`);
        await pause(retry++, signal);
        lock = await readLockfile();
      }
    }
  };
  const me = summonerName((await read("/lol-summoner/v1/current-summoner") ?? {}) as LcuSummoner);
  if (!me) throw new Error("현재 계정을 확인할 수 없습니다.");
  return { puuid: me.puuid, read };
}

function lcuBucket(path: string): string {
  if (path.includes("/games/")) return "lcu-detail";
  if (path.includes("/matches")) return "lcu-history";
  return "lcu-other";
}

function isTransientLcu(error: unknown): boolean {
  if (error instanceof LcuHttpError) return false;
  const text = error instanceof Error ? error.message : String(error);
  return text === "LCU timeout"
    || /ECONNRESET|ECONNREFUSED|EADDRINUSE|EPIPE|ETIMEDOUT|socket hang up/i.test(text);
}

function retryWait(retry: number): number {
  return Math.min(RETRY_WAIT_MAX_MS, RETRY_WAIT_MS * 2 ** Math.min(retry, 4));
}

async function pause(retry: number, signal?: AbortSignal) {
  await wait(retryWait(retry), undefined, { signal });
}
