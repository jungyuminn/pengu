import { InvalidSample, positiveId, samplePatch, type MatchSample } from "../domain/collection-match";

export const COLLECT_CONCURRENCY = 2;

export interface HistoryPage {
  gameIds: number[];
  nextPage: number | null;
  patches?: Record<number, string>;
}

export interface CollectionSource {
  history(account: string, page: number): Promise<HistoryPage | null>;
  detail(gameId: number): Promise<{ sample: MatchSample; accounts: string[] } | null>;
}

export interface WorkItem {
  id: number;
  run: string;
  kind: "history" | "detail";
  ref: string;
  page: number;
}

export type WorkResult =
  | { type: "page"; page: HistoryPage }
  | { type: "match"; sample: MatchSample; patch: string; accounts: string[] }
  | { type: "missing" }
  | { type: "invalid"; reason: string };

export interface CollectionStore {
  next(run: string): WorkItem | null;
  complete(job: WorkItem, result: WorkResult): void;
  finish(run: string): void;
  release?(job: WorkItem): void;
}

export async function collectMatches(
  source: CollectionSource,
  store: CollectionStore,
  run: string,
  stopping = () => false,
  concurrency = 1,
): Promise<void> {
  const workers = Math.max(1, Math.min(concurrency, COLLECT_CONCURRENCY));
  let stopError: unknown;
  await Promise.allSettled(Array.from({ length: workers }, async () => {
    while (!stopping() && !stopError) {
      const job = store.next(run);
      if (!job) return;
      try {
        store.complete(job, await runJob(source, job));
      } catch (error) {
        store.release?.(job);
        stopError = error;
        throw error;
      }
    }
  }));
  if (stopError) throw stopError;
  if (!stopping()) store.finish(run);
}

async function runJob(source: CollectionSource, job: WorkItem): Promise<WorkResult> {
  try {
    if (job.kind === "history") {
      const page = await source.history(job.ref, job.page);
      if (page && (!page.gameIds.every(positiveId) || (page.nextPage !== null &&
        (!Number.isSafeInteger(page.nextPage) || page.nextPage <= job.page)))) {
        throw new InvalidSample("history-page");
      }
      return page ? { type: "page", page } : { type: "missing" };
    }
    const gameId = Number(job.ref);
    const detail = await source.detail(gameId);
    return detail ? { type: "match", ...detail, patch: samplePatch(detail.sample, gameId) } : { type: "missing" };
  } catch (error) {
    if (error instanceof InvalidSample) return { type: "invalid", reason: error.message };
    throw error;
  }
}
