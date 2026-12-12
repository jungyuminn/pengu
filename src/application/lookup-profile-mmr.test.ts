import { describe, expect, it } from "vitest";
import { LookupProfileMmr, type PublishedMmrLookup } from "./lookup-profile-mmr";

const penguin = { gameName: "펭귄", tagLine: "KR1" };

describe("LookupProfileMmr", () => {
  it("maps a published rating onto an estimated tier and keeps a fresh cache", async () => {
    let calls = 0;
    const lookup = new LookupProfileMmr({
      async find() {
        calls += 1;
        return { rating: { score: 1642, games: 40, wins: 22 }, apex: { challenger: 2400, grandmaster: 2250 } };
      },
    });
    expect(lookup.peek(penguin)).toBeUndefined();
    expect(lookup.needsRefresh(penguin)).toBe(true);
    expect(await lookup.refresh(penguin)).toBe(true);
    expect(lookup.peek(penguin)).toEqual({ score: 1642, games: 40, wins: 22, tier: "골드 I" });
    expect(lookup.needsRefresh(penguin)).toBe(false);
    expect(await lookup.refresh(penguin)).toBe(false);
    expect(calls).toBe(1);
  });

  it("treats a missing published row as nothing to show", async () => {
    const lookup = new LookupProfileMmr({ async find() { return null; } });
    expect(await lookup.refresh(penguin)).toBe(false);
    expect(lookup.peek(penguin)).toBeNull();
  });

  it("keeps the last value when a lookup fails, and backs off", async () => {
    let now = 1_000;
    const source: PublishedMmrLookup = {
      async find() {
        throw new Error("offline");
      },
    };
    const lookup = new LookupProfileMmr(source, () => now);
    expect(await lookup.refresh(penguin)).toBe(false);
    expect(lookup.peek(penguin)).toBeUndefined();
    expect(lookup.needsRefresh(penguin)).toBe(false);
    now += 60_000;
    expect(lookup.needsRefresh(penguin)).toBe(true);
  });
});
