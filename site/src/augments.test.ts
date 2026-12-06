import { describe, expect, it } from "vitest";
import { augmentBoard } from "./augments";
import type { SiteAugment } from "./stats";

function aug(id: string, grade: SiteAugment["grade"], rarity: SiteAugment["rarity"] = "gold"): SiteAugment {
  return {
    id,
    names: { ko: id, en: id },
    rarity,
    grade,
    pickRate: 1,
    winRate: 55,
    sample: 10,
  };
}

describe("augmentBoard", () => {
  it("groups augments by grade instead of rarity", () => {
    const html = augmentBoard([aug("silver-s", "S", "silver"), aug("prism-b", "B", "prismatic")]);
    expect(html).toContain('data-grade="S"');
    expect(html).toContain('data-grade="B"');
    expect(html).not.toContain("rarity-col");
    expect(html).toContain("grade-chip");
    expect(html.indexOf("silver-s")).toBeLessThan(html.indexOf("prism-b"));
  });
});
