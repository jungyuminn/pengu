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
  it("matches glued choseong in the name", () => {
    const html = augmentBoard([
      { ...aug("gragas-aug", "S"), names: { ko: "그라가스의 분노", en: "Rage" } },
      { ...aug("other", "A"), names: { ko: "기본으로 돌아가기", en: "Back to Basics" } },
    ], "ㄳ");
    expect(html).toContain("그라가스의 분노");
    expect(html).not.toContain("기본으로 돌아가기");
  });

  it("groups augments by grade instead of rarity", () => {
    const html = augmentBoard([aug("silver-s", "S", "silver"), aug("prism-b", "B", "prismatic")]);
    expect(html).toContain('data-grade="S"');
    expect(html).toContain('data-grade="B"');
    expect(html).not.toContain("rarity-col");
    expect(html).toContain("grade-chip");
    expect(html.indexOf("silver-s")).toBeLessThan(html.indexOf("prism-b"));
  });
});
