import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import { isSyncedToday, localStatsFresh } from "./cache-freshness";

describe("isSyncedToday", () => {
  it("treats the same local day as fresh", () => {
    const now = new Date("2026-11-24T15:00:00+09:00");
    expect(isSyncedToday("2026-11-24T01:00:00+09:00", now)).toBe(true);
    expect(isSyncedToday("2026-11-23T23:00:00+09:00", now)).toBe(false);
  });
});

describe("localStatsFresh", () => {
  it("needs a local snapshot from today", () => {
    const now = new Date("2026-11-24T15:00:00+09:00");
    expect(localStatsFresh(snapshot("2026-11-24T01:00:00+09:00"), now)).toBe(true);
    expect(localStatsFresh(snapshot("2026-11-23T23:00:00+09:00"), now)).toBe(false);
    expect(localStatsFresh(null, now)).toBe(false);
  });
});

function snapshot(syncedAt: string): StatsSnapshot {
  return {
    patch: "16.23",
    source: "local",
    syncedAt,
    attribution: "로컬 수집",
    augments: [],
    champions: [],
  };
}
