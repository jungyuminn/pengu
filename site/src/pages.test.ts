import { describe, expect, it } from "vitest";
import { championIdFromHash, pageFromHash, patchFromSearch } from "./pages";

describe("pageFromHash", () => {
  it("treats home and stats as the current overview", () => {
    expect(pageFromHash("")).toBe("stats");
    expect(pageFromHash("#stats")).toBe("stats");
    expect(pageFromHash("stats")).toBe("stats");
  });

  it("opens the champion tier board", () => {
    expect(pageFromHash("#champions")).toBe("champions");
  });

  it("opens a champion in the stats detail pane", () => {
    expect(pageFromHash("#c-103")).toBe("stats");
    expect(pageFromHash("tiers")).toBe("stats");
  });

  it("opens the augment board", () => {
    expect(pageFromHash("#augments")).toBe("augments");
  });

  it("opens the MMR search directly without treating it as a champion", () => {
    expect(pageFromHash("#mmr")).toBe("mmr");
    expect(championIdFromHash("#mmr")).toBeNull();
  });
});

describe("championIdFromHash", () => {
  it("reads a champion id", () => {
    expect(championIdFromHash("#c-12")).toBe(12);
    expect(championIdFromHash("augments")).toBeNull();
  });
});

describe("patchFromSearch", () => {
  it("reads a client patch from the query", () => {
    expect(patchFromSearch("?p=16.22")).toBe("16.22");
    expect(patchFromSearch("p=16.22&x=1")).toBe("16.22");
    expect(patchFromSearch("?p=latest")).toBeNull();
    expect(patchFromSearch("")).toBeNull();
  });
});
