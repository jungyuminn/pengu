import { describe, expect, it } from "vitest";
import { bannerTrack, matchesQuery } from "./view";
import type { SiteChampion } from "./stats";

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
