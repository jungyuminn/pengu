import { describe, expect, it } from "vitest";
import { CHALLENGER_SIZE, GRANDMASTER_SIZE, MASTER_FLOOR, tierForScore } from "./mayhem-ranks";

describe("estimated rank caps", () => {
  it("keeps a 300-player Challenger ladder and a 1,000-player Grandmaster band", () => {
    expect(CHALLENGER_SIZE).toBe(300);
    expect(GRANDMASTER_SIZE).toBe(1000);
    expect(MASTER_FLOOR).toBe(2100);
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
  });

  it("uses the season's Master ladder cuts when the index provides them", () => {
    const apex = { challenger: 2173, grandmaster: 2110 };
    expect(tierForScore(2173, apex)).toBe("챌린저");
    expect(tierForScore(2110, apex)).toBe("그랜드마스터");
    expect(tierForScore(2100, apex)).toBe("마스터");
    expect(tierForScore(2099, apex)).toBe("다이아몬드 I");
  });
});
