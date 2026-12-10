import { beforeEach, describe, expect, it } from "vitest";
import { applyLocale } from "./locale";
import {
  groupPatchesBySeason,
  indexFromPatch,
  parsePatchIndex,
  patchDetailsUrl,
  patchStatsUrl,
  seasonLabel,
  seasonOf,
} from "./patch-index";

beforeEach(() => applyLocale("ko"));

describe("parsePatchIndex", () => {
  it("keeps season and patch together", () => {
    expect(parsePatchIndex({
      current: "16.23",
      patches: [
        { patch: "16.23", season: 3, games: 50 },
        { patch: "16.12", season: 2, games: 8 },
        { patch: "nope" },
      ],
    })).toEqual({
      current: "16.23",
      patches: [
        { patch: "16.23", season: 3, games: 50 },
        { patch: "16.12", season: 2, games: 8 },
      ],
    });
  });
});

describe("groupPatchesBySeason", () => {
  it("keeps newest-first patches in season blocks", () => {
    expect(groupPatchesBySeason([
      { patch: "16.23", season: 3, games: 50 },
      { patch: "16.22", season: 3, games: 20 },
      { patch: "16.12", season: 2, games: 8 },
    ])).toEqual([
      { season: 3, patches: [
        { patch: "16.23", season: 3, games: 50 },
        { patch: "16.22", season: 3, games: 20 },
      ] },
      { season: 2, patches: [{ patch: "16.12", season: 2, games: 8 }] },
    ]);
  });
});

describe("seasonOf", () => {
  it("maps client patches onto Mayhem seasons", () => {
    expect(seasonOf("16.23")).toBe(3);
    expect(seasonOf("16.12")).toBe(2);
    expect(seasonOf("16.2")).toBe(0);
    expect(indexFromPatch("16.23", 10)).toEqual({
      current: "16.23",
      patches: [{ patch: "16.23", season: 3, games: 10 }],
    });
  });
});

describe("patch labels", () => {
  it("keeps season names for the menu groups", () => {
    expect(seasonLabel(3)).toBe("시즌3");
    expect(seasonLabel(0)).toBe("프리시즌");
  });
});

describe("patch file urls", () => {
  it("uses the live files for the current patch", () => {
    expect(patchStatsUrl("16.23", "16.23")).toBe("https://pengu-stats.pages.dev/stats.json");
    expect(patchDetailsUrl("16.22", "16.23")).toBe("https://pengu-stats.pages.dev/p/16.22/champions.json");
  });
});
