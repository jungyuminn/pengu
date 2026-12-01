import { describe, expect, it } from "vitest";
import {
  collectMatches,
  type CollectionSource,
  type CollectionStore,
  type WorkItem,
  type WorkResult,
} from "./collect-matches";

class MemoryStore implements CollectionStore {
  readonly seen: number[] = [];
  private readonly open: WorkItem[];
  finished = false;

  constructor(ids: number[]) {
    this.open = ids.map((id, index) => ({
      id: index + 1, run: "r", kind: "detail" as const, ref: String(id), page: 0,
    }));
  }

  next(): WorkItem | null {
    return this.open.shift() ?? null;
  }

  complete(_job: WorkItem, _result: WorkResult): void {}

  finish(): void {
    this.finished = true;
  }

  release(job: WorkItem): void {
    this.open.unshift(job);
  }
}

describe("collectMatches", () => {
  it("covers two workers without repeating a job", async () => {
    const store = new MemoryStore([1, 2, 3, 4]);
    const source: CollectionSource = {
      history: async () => null,
      detail: async (gameId) => {
        store.seen.push(gameId);
        await new Promise((resolve) => setTimeout(resolve, 5));
        return null;
      },
    };
    await collectMatches(source, store, "r", () => false, 2);
    expect([...store.seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    expect(store.finished).toBe(true);
  });
});
