import { describe, expect, it, vi } from "vitest";
import { createMmrSearch, type MmrState } from "./mmr-search";
import type { MmrIndex, MmrLookupResult } from "./mmr-data";
import type { MmrRecord, MmrSeason } from "./mmr";

const index: MmrIndex = { version: 1, season: 3, generation: "abc0", updatedAt: "", shards: 256, players: 2 };
const record = { score: 1590, games: 5, wins: 3 };

function setup() {
  const load = vi.fn(async (season: MmrSeason): Promise<MmrIndex> => ({ ...index, season }));
  const lookup = vi.fn<(index: MmrIndex, normalizedId: string, signal: AbortSignal) => Promise<MmrRecord | null>>()
    .mockResolvedValue(record);
  const api = vi.fn<(index: MmrIndex, raw: string, signal: AbortSignal) => Promise<MmrLookupResult>>()
    .mockResolvedValue({ state: "missing" });
  const states: MmrState[] = [];
  const meta = vi.fn();
  const search = createMmrSearch(load, lookup, api, (state) => states.push(state), meta);
  return { load, lookup, api, states, meta, search };
}

describe("MMR search lifecycle", () => {
  it("opens without requesting player data and does not reset results on re-entry", async () => {
    const { load, lookup, api, states, search, meta } = setup();
    expect(load).not.toHaveBeenCalled();
    await search.open();
    expect(states.map((state) => state.kind)).toEqual(["loading-index", "ready"]);
    expect(lookup).not.toHaveBeenCalled();
    expect(meta).toHaveBeenCalledWith(index);
    await search.submit(" <펭 구>＃K R1 ");
    expect(lookup).toHaveBeenCalledWith(index, "<펭구>#kr1", expect.any(AbortSignal));
    search.close();
    await search.open();
    expect(states.at(-1)).toEqual({ kind: "found", id: "<펭 구>＃K R1", record });
    expect(load).toHaveBeenCalledTimes(1);
    await search.submit("다른#KR1");
    expect(meta).toHaveBeenCalledTimes(1);
    expect(api).not.toHaveBeenCalled();
  });

  it("looks up an exact static miss but not a partial name, even if the manifest has no names", async () => {
    const { load, lookup, api, states, search } = setup();
    await search.submit("펭구");
    expect(states.at(-1)).toEqual({ kind: "invalid" });
    expect(load).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
    lookup.mockResolvedValueOnce(null);
    await search.submit(" 펭구#KR1 ");
    expect(states.at(-1)).toEqual({ kind: "missing", id: "펭구#KR1" });
    expect(api).toHaveBeenCalledWith(index, " 펭구#KR1 ", expect.any(AbortSignal));
    const empty = setup();
    empty.load.mockResolvedValue({ ...index, players: 0, ratedPlayers: 0 });
    empty.lookup.mockResolvedValue(null);
    await empty.search.open();
    expect(empty.states.at(-1)).toEqual({ kind: "empty" });
    expect(empty.api).not.toHaveBeenCalled();
    await empty.search.submit("펭구#KR1");
    expect(empty.api).toHaveBeenCalledTimes(1);
    expect(empty.states.at(-1)).toEqual({ kind: "missing", id: "펭구#KR1" });
  });

  it("shares an in-flight manifest and requests only the latest submitted ID", async () => {
    const { load, lookup, states, search } = setup();
    let finish!: (index: MmrIndex) => void;
    load.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const pending = [search.open(), search.submit("old#KR1"), search.submit("new#KR1")];
    finish(index);
    await Promise.all(pending);
    expect(load).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith(index, "new#kr1", expect.any(AbortSignal));
    expect(states.at(-1)).toEqual({ kind: "found", id: "new#KR1", record });
  });

  it.each(["success", "miss", "failure"])("ignores a stale shard %s after a newer submit", async (outcome) => {
    const { lookup, api, states, search } = setup();
    await search.open();
    let settle!: () => void;
    const old = new Promise<MmrRecord | null>((resolve, reject) => {
      settle = () => outcome === "failure" ? reject(new Error("offline")) : resolve(outcome === "miss" ? null : record);
    });
    lookup.mockReturnValueOnce(old).mockResolvedValueOnce(null);
    const first = search.submit("old#KR1");
    await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    await search.submit("new#KR1");
    settle();
    await first;
    expect(states.at(-1)).toEqual({ kind: "missing", id: "new#KR1" });
    expect(api.mock.calls.map(([, raw]) => raw)).toEqual(["new#KR1"]);
  });

  it("retries both initial index failure and a shard that moved to a newer generation", async () => {
    const { load, lookup, api, states, search } = setup();
    load.mockRejectedValueOnce(new Error("503"));
    await search.open();
    expect(states.at(-1)).toEqual({ kind: "error", id: null });
    await search.retry();
    expect(states.at(-1)).toEqual({ kind: "ready" });
    lookup.mockRejectedValueOnce(new Error("404"));
    await search.submit("펭구#KR1");
    expect(states.at(-1)).toEqual({ kind: "error", id: "펭구#KR1" });
    expect(api).not.toHaveBeenCalled();
    const updated = { ...index, generation: "abc1" };
    load.mockResolvedValueOnce(updated);
    await search.retry();
    expect(lookup).toHaveBeenLastCalledWith(updated, "펭구#kr1", expect.any(AbortSignal));
    expect(states.at(-1)).toEqual({ kind: "found", id: "펭구#KR1", record });
  });

  it("switches season without losing the exact submitted ID or showing the old season's rating", async () => {
    const { load, lookup, api, states, search } = setup();
    const raw = "  P eng U#Kr1 ";
    await search.submit(raw);
    lookup.mockResolvedValue(null);
    api.mockResolvedValue({ state: "found", record: { ...record, score: 1200 } });
    await search.selectSeason(0);
    expect(load.mock.calls).toEqual([[3], [0]]);
    expect(lookup).toHaveBeenLastCalledWith({ ...index, season: 0 }, "pengu#kr1", expect.any(AbortSignal));
    expect(api).toHaveBeenCalledWith({ ...index, season: 0 }, raw, expect.any(AbortSignal));
    expect(states.at(-1)).toEqual({ kind: "found", id: raw.trim(), record: { ...record, score: 1200 } });
  });

  it("does not publish late season metadata or query a player just by opening or switching an empty form", async () => {
    const { load, lookup, api, states, search, meta } = setup();
    let finish!: (index: MmrIndex) => void;
    load.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const old = search.open();
    await search.selectSeason(1);
    finish(index);
    await old;
    expect(meta.mock.calls).toEqual([[{ ...index, season: 1 }]]);
    expect(states.at(-1)).toEqual({ kind: "ready" });
    expect(lookup).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
  });

  it.each(["edit", "submit", "season", "close"] as const)("ignores late API results after %s", async (action) => {
    const { lookup, api, states, search } = setup();
    lookup.mockResolvedValueOnce(null);
    let finish!: (result: MmrLookupResult) => void;
    api.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const old = search.submit("old#KR1");
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1));
    if (action === "edit") await search.edit();
    if (action === "submit") await search.submit("new#KR1");
    if (action === "season") await search.selectSeason(0);
    if (action === "close") {
      search.close();
      await search.open();
    }
    const state = states.at(-1);
    expect(api.mock.calls[0][2].aborted).toBe(true);
    finish({ state: "unavailable" });
    await old;
    expect(states.at(-1)).toBe(state);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it.each(["pending", "unavailable"] as const)("offers a manual retry for %s without polling or treating it as missing", async (state) => {
    const { load, lookup, api, states, search } = setup();
    lookup.mockResolvedValueOnce(null);
    api.mockResolvedValueOnce({ state });
    await search.submit("펭구#KR1");
    expect(states.at(-1)).toEqual({ kind: state, id: "펭구#KR1" });
    search.close();
    await search.open();
    expect(api).toHaveBeenCalledTimes(1);
    load.mockResolvedValueOnce({ ...index, generation: "new" });
    await search.retry();
    expect(lookup).toHaveBeenLastCalledWith({ ...index, generation: "new" }, "펭구#kr1", expect.any(AbortSignal));
    expect(states.at(-1)).toEqual({ kind: "found", id: "펭구#KR1", record });
    expect(api).toHaveBeenCalledTimes(1);
  });
});
