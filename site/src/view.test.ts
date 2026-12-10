import { afterEach, describe, expect, it } from "vitest";
import { applyLocale } from "./locale";
import { bannerTrack, championChip, championGradeBoard, championHoverTip, matchesQuery } from "./view";
import type { SiteChampion } from "./stats";

afterEach(() => applyLocale("ko"));

function champ(id: number, grade: SiteChampion["grade"]): SiteChampion {
  return {
    id,
    key: `k${id}`,
    names: { ko: `챔${id}`, en: `c${id}` },
    iconUrl: null,
    grade,
    pickRate: 1,
    winRate: 55,
  };
}

describe("bannerTrack", () => {
  it("duplicates S and A faces for a looping strip", () => {
    const html = bannerTrack([champ(1, "S"), champ(2, "A"), champ(3, "B")]);
    expect(html.match(/class="stage-set"/g)).toHaveLength(2);
    expect(html).toContain("img/champion/k1.png");
    expect(html).toContain("img/champion/k2.png");
    expect(html).not.toContain("img/champion/k3.png");
  });
});

describe("championGradeBoard", () => {
  it("filters chips by search without changing ranks", () => {
    const html = championGradeBoard(
      [champ(1, "B"), champ(2, "S"), champ(3, "A")],
      2,
      "",
      null,
      "챔2",
    );
    expect(html).toContain('data-id="2"');
    expect(html).not.toContain('data-id="1"');
    expect(html).not.toContain('data-id="3"');
  });

  it("puts champions in S A B C rows as chips", () => {
    const html = championGradeBoard([champ(1, "B"), champ(2, "S"), champ(3, "A")], 2);
    expect(html.indexOf('data-grade="S"')).toBeLessThan(html.indexOf('data-grade="A"'));
    expect(html.indexOf('data-grade="A"')).toBeLessThan(html.indexOf('data-grade="B"'));
    expect(html).toContain('data-id="2"');
    expect(html).toContain("grade-chip active");
    expect(html).toContain("grade-items");
    expect(html).toContain("data-tip");
    expect(html).toContain('data-tip-title="챔2"');
  });

  it("uses the english name when the locale is en", () => {
    applyLocale("en");
    expect(championChip(champ(2, "S"), 2)).toContain('data-tip-title="c2"');
  });
});

describe("championHoverTip", () => {
  it("shows rank, win rate, pick rate and sample", () => {
    const tip = championHoverTip({ ...champ(1, "S"), winRate: 54, pickRate: 10.4, sample: 176506 }, 1, 1000);
    expect(tip).toContain("순위: 1위");
    expect(tip).toContain("승률: 54.0%");
    expect(tip).toContain("픽률: 10.40%");
    expect(tip).toContain("표본: 176,506");
  });
});

describe("matchesQuery", () => {
  const tf: SiteChampion = {
    id: 4,
    key: "TwistedFate",
    names: { ko: "트위스티드 페이트", en: "Twisted Fate" },
    iconUrl: null,
    grade: "A",
    pickRate: 1,
    winRate: 51,
  };

  it("matches chosung, nicknames and latin initials", () => {
    expect(matchesQuery(tf, "트페")).toBe(true);
    expect(matchesQuery(tf, "ㅌㅍ")).toBe(true);
    expect(matchesQuery(tf, "tf")).toBe(true);
    expect(matchesQuery(tf, "이즈")).toBe(false);
  });

  it("does not treat 이즈 as a hit inside 라이즈", () => {
    const ryze: SiteChampion = {
      ...tf,
      id: 13,
      key: "Ryze",
      names: { ko: "라이즈", en: "Ryze" },
    };
    expect(matchesQuery(ryze, "이즈")).toBe(false);
    expect(matchesQuery(ryze, "라이즈")).toBe(true);
  });
});
