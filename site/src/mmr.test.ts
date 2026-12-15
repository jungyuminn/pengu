import { describe, expect, it } from "vitest";
import {
  latestMmrSeason, majorTier, mmrTiers, mmrTitle, normalizeRiotId, profileIconUrl, rankedEmblemUrl, tierForScore,
} from "./mmr";

describe("MMR season heading", () => {
  it("defaults to season 3 and names earlier seasons without calling preseason season 0", () => {
    expect(mmrTitle(latestMmrSeason)).toBe("시즌3 아수라장 MMR 조회");
    expect(mmrTitle(2)).toBe("시즌2 아수라장 MMR 조회");
    expect(mmrTitle(1)).toBe("시즌1 아수라장 MMR 조회");
    expect(mmrTitle(0)).toBe("프리시즌 아수라장 MMR 조회");
  });
});

describe("summoner icon url", () => {
  it("uses Data Dragon static pngs instead of Community Dragon latest", () => {
    expect(profileIconUrl(29)).toBe("https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/29.png");
    expect(profileIconUrl(0)).toBe("https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/0.png");
    expect(profileIconUrl(null)).toBeNull();
  });
});

describe("KR Riot ID", () => {
  it("normalizes the full ID but keeps meaningful punctuation and the tag", () => {
    expect(normalizeRiotId("  Ｐeng u . 1 ＃ Ｋ Ｒ１  ")).toBe("pengu.1#kr1");
    expect(normalizeRiotId("펭 구#K\tR　1")).toBe("펭구#kr1");
    expect(normalizeRiotId("펭구#EUW")).not.toBe(normalizeRiotId("펭구#KR1"));
  });

  it.each(["", "펭구", "#", " #KR1", "펭구#  ", "펭구#KR#1"])("rejects incomplete or ambiguous input %j", (id) => {
    expect(normalizeRiotId(id)).toBeNull();
  });
});

describe("estimated MMR tiers", () => {
  it("maps a score onto Iron–Diamond divisions and a Master ladder", () => {
    expect(tierForScore(734)).toBe("아이언 IV");
    expect(tierForScore(1199)).toBe("아이언 I");
    expect(tierForScore(1200)).toBe("브론즈 IV");
    expect(tierForScore(1413)).toBe("실버 III");
    expect(tierForScore(1500)).toBe("골드 IV");
    expect(tierForScore(2099)).toBe("다이아몬드 I");
    expect(tierForScore(2100)).toBe("마스터");
    expect(tierForScore(2250)).toBe("그랜드마스터");
    expect(tierForScore(2400)).toBe("챌린저");
    expect(majorTier("실버 III")).toBe("실버");
    expect(majorTier("그랜드마스터")).toBe("그랜드마스터");
    expect(rankedEmblemUrl("에메랄드 II")).toContain("/images/emerald.png");
    expect(rankedEmblemUrl("챌린저")).toContain("/images/challenger.png");
  });

  it("uses the season's Master ladder cuts when the index provides them", () => {
    const apex = { challenger: 2173, grandmaster: 2110 };
    expect(tierForScore(2173, apex)).toBe("챌린저");
    expect(tierForScore(2110, apex)).toBe("그랜드마스터");
    expect(tierForScore(2100, apex)).toBe("마스터");
    expect(tierForScore(2099, apex)).toBe("다이아몬드 I");
  });

  it("keeps the legend on major tiers, not every division", () => {
    expect(mmrTiers.map((tier) => [tier.name, tier.range])).toEqual([
      ["아이언", "1,200 미만"], ["브론즈", "1,200–1,349"], ["실버", "1,350–1,499"],
      ["골드", "1,500–1,649"], ["플래티넘", "1,650–1,799"], ["에메랄드", "1,800–1,949"],
      ["다이아몬드", "1,950–2,099"], ["마스터", "2,100 이상"],
      ["그랜드마스터", "상위 1,000"], ["챌린저", "상위 300"],
    ]);
  });
});
