import { describe, expect, it } from "vitest";
import { patchListings, publishedPatchIndex } from "./published-patches";

describe("patchListings", () => {
  it("keeps patches that already have a game count", () => {
    expect(patchListings([
      { patch: "16.23", games: 10 },
      { patch: "16.22", games: 0 },
      { patch: "16.21" },
      null,
    ])).toEqual([{ patch: "16.23", games: 10 }]);
  });
});

describe("publishedPatchIndex", () => {
  it("groups client patches by Mayhem season, newest first", () => {
    expect(publishedPatchIndex("16.23", [
      { patch: "16.22", games: 20 },
      { patch: "16.23", games: 50 },
      { patch: "16.12", games: 8 },
      { patch: "16.2", games: 3 },
    ])).toEqual({
      current: "16.23",
      patches: [
        { patch: "16.23", season: 3, games: 50 },
        { patch: "16.22", season: 3, games: 20 },
        { patch: "16.12", season: 2, games: 8 },
        { patch: "16.2", season: 0, games: 3 },
      ],
    });
  });

  it("skips patches that are not a Mayhem season", () => {
    expect(publishedPatchIndex("16.23", [
      { patch: "16.23", games: 1 },
      { patch: "15.20", games: 9 },
    ]).patches).toEqual([{ patch: "16.23", season: 3, games: 1 }]);
  });
});
