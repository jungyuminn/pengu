import { describe, expect, it } from "vitest";
import { PAGE_PANEL, PAGE_VIEW } from "./page-swap";

describe("page surfaces", () => {
  it("keeps stats and champions on the same panel", () => {
    expect(PAGE_PANEL.stats).toBe(PAGE_PANEL.champions);
    expect(PAGE_VIEW.stats).toBe(".live-board");
    expect(PAGE_VIEW.champions).toBe("#champView");
  });

  it("gives augments and mmr their own panels", () => {
    expect(PAGE_PANEL.augments).toBe("#augments");
    expect(PAGE_PANEL.mmr).toBe("#mmr");
    expect(PAGE_VIEW.augments).toBeNull();
    expect(PAGE_VIEW.mmr).toBeNull();
  });
});
