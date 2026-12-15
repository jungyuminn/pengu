import { latestMmrSeason, normalizeRiotId, type MmrRecord, type MmrSeason } from "./mmr.js";
import type { MmrIndex, MmrLookupResult } from "./mmr-data.js";

export type MmrState =
  | { kind: "loading-index" | "ready" | "invalid" | "empty" }
  | { kind: "searching" | "missing" | "pending" | "unavailable"; id: string }
  | { kind: "error"; id: string | null }
  | { kind: "found"; id: string; record: MmrRecord };

export function createMmrSearch(
  loadIndex: (season: MmrSeason) => Promise<MmrIndex>,
  lookup: (index: MmrIndex, normalizedId: string, signal: AbortSignal) => Promise<MmrRecord | null>,
  requestLookup: (index: MmrIndex, raw: string, signal: AbortSignal) => Promise<MmrLookupResult>,
  show: (state: MmrState) => void,
  showIndex: (index: MmrIndex) => void,
) {
  let season = latestMmrSeason;
  let index: Promise<MmrIndex> | undefined;
  let active: AbortController | null = null;
  let needsOpen = true;
  let last: string | null = null;
  let published: string | null = null;

  async function run(raw: string | null): Promise<void> {
    active?.abort();
    const current = active = new AbortController();
    const { signal } = current;
    needsOpen = false;
    last = raw;
    const normalized = raw === null ? null : normalizeRiotId(raw);
    const id = raw?.trim() ?? null;
    try {
      if (raw !== null && !normalized) return show({ kind: "invalid" });
      show(id === null ? { kind: "loading-index" } : { kind: "searching", id });
      const data = await (index ??= loadIndex(season));
      if (signal.aborted) return;
      const stamp = `${data.season}:${data.generation}`;
      if (published !== stamp) {
        published = stamp;
        showIndex(data);
      }
      if (raw === null || id === null || normalized === null) {
        return show({ kind: data.ratedPlayers === 0 || data.games === 0 ? "empty" : "ready" });
      }
      const record = await lookup(data, normalized, signal);
      if (signal.aborted) return;
      if (record) return show({ kind: "found", id, record });

      const result = await requestLookup(data, raw, signal);
      if (signal.aborted) return;
      if (result.state === "found") show({ kind: "found", id, record: result.record });
      else show({ kind: result.state, id });
    } catch {
      if (signal.aborted) return;
      index = undefined;
      show({ kind: "error", id });
    } finally {
      if (active === current) active = null;
    }
  }

  return {
    open: () => needsOpen ? run(null) : Promise.resolve(),
    close() {
      if (!active) return;
      active.abort();
      active = null;
      needsOpen = true;
    },
    selectSeason(next: MmrSeason) {
      if (season === next) return Promise.resolve();
      season = next;
      index = undefined;
      return run(last !== null && normalizeRiotId(last) ? last : null);
    },
    edit: () => last !== null ? run(null) : Promise.resolve(),
    submit: (raw: string) => run(raw),
    retry() {
      // Publication may have completed while the player was waiting.
      index = undefined;
      return run(last);
    },
  };
}
