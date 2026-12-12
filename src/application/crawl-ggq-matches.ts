import type { MatchSample } from "../domain/collection-match";
import { recordCount, timed, timedAsync } from "../infrastructure/collection/collect-timings";
import { fetchGqMayhemPage, gqLinkNextPage, gqNextPage, gqRetryable, GqHttpError } from "../infrastructure/collection/ggq-client";
import { gqTakeAlpha } from "../infrastructure/collection/sqlite-ggq";
import type { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

export const GGQ_CONCURRENCY = 8;
export const GGQ_MAX_CONCURRENCY = 12;
export const GGQ_MIN_CONCURRENCY = 2;
export const GGQ_DEEP_SHARE = 0.25;

export function gqDeepSlots(cap: number): number {
  return Math.max(1, Math.floor(cap * GGQ_DEEP_SHARE));
}

type GqJob = { puuid: string; page: number; deep: boolean };
type GqFetched = { job: GqJob; rows?: unknown[]; error?: unknown };

export async function crawlGqMatches(
  store: SqliteCollectionStore,
  stopping: () => boolean,
  options: {
    fetchPage?: (puuid: string, page: number) => Promise<unknown[]>;
    concurrency?: number;
    onSaved?: (sample: MatchSample) => void;
  } = {},
): Promise<void> {
  const fetchPage = options.fetchPage ?? fetchGqMayhemPage;
  const maxWorkers = Math.max(1, Math.min(options.concurrency ?? GGQ_CONCURRENCY, GGQ_MAX_CONCURRENCY));
  const floor = Math.min(GGQ_MIN_CONCURRENCY, maxWorkers);
  const patch = store.latestPatch();
  console.log("안 붙은 사람과 겹친 사람을 고릅니다.");
  const bridges = store.seedGqLinkBridges();
  if (bridges) console.log(`안 붙은 사람과 겹친 ${bridges}명의 예전 전적을 2페이지부터 엽니다.`);
  if (patch && !gqTakeAlpha()) store.seedGqHotFromPatch(patch);
  store.coolGqParked();

  let cap = maxWorkers;
  let inflight = 0;
  let inflightDeep = 0;
  let pauseUntil = 0;
  let recovered = 0;
  const done: GqFetched[] = [];
  let wake: (() => void) | undefined;
  const signal = () => {
    wake?.();
    wake = undefined;
  };

  const takeJob = (): GqJob | null => {
    const preferDeep = inflightDeep < gqDeepSlots(cap);
    if (preferDeep) {
      const deep = store.takeGqDeepJob();
      if (deep) return { ...deep, deep: true };
      const live = store.takeGqJob();
      return live ? { ...live, deep: false } : null;
    }
    const live = store.takeGqJob();
    if (live) return { ...live, deep: false };
    const deep = store.takeGqDeepJob();
    return deep ? { ...deep, deep: true } : null;
  };

  const launch = () => {
    while (inflight < cap && Date.now() >= pauseUntil && !stopping()) {
      const job = takeJob();
      if (!job) break;
      inflight += 1;
      if (job.deep) inflightDeep += 1;
      void timedAsync("ggq-history", () => fetchPage(job.puuid, job.page)).then(
        rows => {
          done.push({ job, rows });
          signal();
        },
        error => {
          done.push({ job, error });
          signal();
        },
      );
    }
  };

  while (!stopping() || inflight > 0) {
    if (!stopping()) launch();
    if (!done.length) {
      if (inflight === 0) {
        if (stopping()) break;
        await sleep(250, stopping);
        continue;
      }
      await new Promise<void>(resolve => {
        wake = resolve;
        setTimeout(resolve, 50);
      });
      continue;
    }
    const item = done.shift()!;
    inflight -= 1;
    if (item.job.deep) inflightDeep -= 1;
    if (!stopping()) launch();
    if (item.error !== undefined) {
      store.releaseGqJob(item.job.puuid);
      if (stopping()) continue;
      if (retryableGqError(item.error)) {
        if (item.error instanceof GqHttpError) {
          cap = Math.max(floor, cap - 1);
          recovered = 0;
          recordCount("ggq-backoff");
          pauseUntil = Date.now() + (item.error.retryAfterMs || 1000);
        } else {
          pauseUntil = Date.now() + 1000;
        }
        continue;
      }
      throw item.error;
    }
    const rows = item.rows ?? [];
    recordCount("job-ggq-history");
    const { added } = timed("ggq-ingest", () => store.ingestGqPage(rows));
    for (const sample of added) options.onSaved?.(sample);
    if (item.job.deep) {
      store.completeGqJob(item.job.puuid, gqLinkNextPage(rows, item.job.page));
    } else if (added.length === 0) {
      recordCount("ggq-skip-empty");
      store.completeGqJob(item.job.puuid, null);
    } else {
      store.completeGqJob(item.job.puuid, gqNextPage(rows, item.job.page, store.latestPatch()));
      if (cap < maxWorkers) {
        recovered += 1;
        if (recovered >= 15) {
          cap += 1;
          recovered = 0;
        }
      }
    }
    await new Promise<void>(resolve => setImmediate(resolve));
  }
}

function retryableGqError(error: unknown): boolean {
  if (error instanceof GqHttpError && gqRetryable(error.status)) return true;
  if (!(error instanceof Error)) return false;
  if (error.name === "TimeoutError" || error.name === "AbortError") return true;
  return error.name === "TypeError" && error.message === "fetch failed";
}

function sleep(ms: number, stopping: () => boolean): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms);
    if (stopping()) {
      clearTimeout(timer);
      resolve();
    }
  });
}
