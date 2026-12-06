import type { MatchSample } from "../domain/collection-match";
import { recordCount, timedAsync } from "../infrastructure/collection/collect-timings";
import { fetchGqMayhemPage, gqNextPage, GqHttpError } from "../infrastructure/collection/ggq-client";
import type { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

export const GGQ_CONCURRENCY = 3;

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
  const workers = Math.max(1, Math.min(options.concurrency ?? GGQ_CONCURRENCY, GGQ_CONCURRENCY));
  store.seedGqFromPeers();
  await Promise.all(Array.from({ length: workers }, () => worker(store, stopping, fetchPage, options.onSaved)));
}

async function worker(
  store: SqliteCollectionStore,
  stopping: () => boolean,
  fetchPage: (puuid: string, page: number) => Promise<unknown[]>,
  onSaved?: (sample: MatchSample) => void,
): Promise<void> {
  while (!stopping()) {
    const job = store.takeGqJob();
    if (!job) {
      await sleep(250, stopping);
      continue;
    }
    try {
      const rows = await timedAsync("ggq-history", () => fetchPage(job.puuid, job.page));
      recordCount("job-ggq-history");
      const added = store.ingestGqPage(rows);
      for (const sample of added) onSaved?.(sample);
      store.completeGqJob(job.puuid, gqNextPage(rows, job.page));
      await new Promise<void>(resolve => setImmediate(resolve));
    } catch (error) {
      store.releaseGqJob(job.puuid);
      if (error instanceof GqHttpError) {
        await sleep(error.retryAfterMs || 1000, stopping);
        continue;
      }
      throw error;
    }
  }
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
