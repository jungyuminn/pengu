import { describe, expect, it } from "vitest";
import { championIdFromHash, pageFromHash } from "./pages";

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
