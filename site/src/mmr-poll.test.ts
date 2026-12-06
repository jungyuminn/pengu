import { afterEach, expect, it, vi } from "vitest";
import { awaitMmrLookup } from "./mmr-poll";
import type { MmrIndex } from "./mmr-data";

const index: MmrIndex = { season: 3, version: 1, generation: "g1", updatedAt: "", players: 0, shards: 256 };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("displays the on-demand result without making the visitor search a second time", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ state: "pending" }, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ state: "found", score: 1530, games: 12, wins: 7 }));
  vi.stubGlobal("fetch", fetch);
  const result = awaitMmrLookup(index, "펭구#KR1", new AbortController().signal);
  await vi.advanceTimersByTimeAsync(3001);
  await expect(result).resolves.toMatchObject({ state: "found", record: { score: 1530 } });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("abandons pending work when the visitor switches season", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => Response.json({state:"pending"}, {status:202}));
  vi.stubGlobal("fetch", fetch);
  const controller = new AbortController();
  const result = awaitMmrLookup(index, "펭구#KR1", controller.signal);
  await vi.advanceTimersByTimeAsync(1);
  const aborted = expect(result).rejects.toMatchObject({name:"AbortError"});
  controller.abort();
  await vi.runAllTimersAsync();
  await aborted;
  expect(fetch).toHaveBeenCalledTimes(1);
});
