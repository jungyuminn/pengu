import type { MatchSample } from "../domain/collection-match";
import type { CollectionStore, WorkItem, WorkResult } from "./collect-matches";

export interface MatchRelay {
  enqueue(sample: MatchSample): void;
}

export class RelayCollectionStore implements CollectionStore {
  constructor(
    private readonly inner: CollectionStore,
    private readonly relay: MatchRelay,
  ) {}

  next(run: string) {
    return this.inner.next(run);
  }

  complete(job: WorkItem, result: WorkResult): void {
    this.inner.complete(job, result);
    if (result.type === "match") this.relay.enqueue(result.sample);
  }

  release(job: WorkItem): void {
    this.inner.release?.(job);
  }

  finish(run: string): void {
    this.inner.finish(run);
  }
}
