import { describe, expect, it } from "vitest";
import { gradeAdvice, gradeFromAramggTier, gradeFromScoreSigma, tierNumber } from "./grade";

describe("gradeFromAramggTier", () => {
  it("maps numeric tiers to S-C", () => {
    expect(gradeFromAramggTier(1)).toBe("S");
    expect(gradeFromAramggTier(2)).toBe("A");
    expect(gradeFromAramggTier(3)).toBe("B");
    expect(gradeFromAramggTier(4)).toBe("C");
    expect(gradeFromAramggTier(5)).toBe("D");
  });

  it("maps letter labels", () => {
    expect(gradeFromAramggTier("S+")).toBe("S");
    expect(gradeFromAramggTier("T3")).toBe("B");
    expect(gradeFromAramggTier("D")).toBe("D");
    expect(gradeFromAramggTier("T5")).toBe("D");
  });
});

describe("tierNumber", () => {
  it("maps S-D to 1-5", () => {
    expect(tierNumber("S")).toBe(1);
    expect(tierNumber("A")).toBe(2);
    expect(tierNumber("B")).toBe(3);
    expect(tierNumber("C")).toBe(4);
    expect(tierNumber("D")).toBe(5);
  });
});

describe("gradeAdvice", () => {
  it("explains each grade in one line", () => {
    expect(gradeAdvice("S")).toBe("성능과 인기가 모두 좋아요");
    expect(gradeAdvice("A")).toBe("안정적으로 자주 골라요");
    expect(gradeAdvice("B")).toBe("상황에 따라 선택해요");
    expect(gradeAdvice("C")).toBe("이 챔피언에겐 잘 맞지 않아요");
    expect(gradeAdvice("D")).toBe("이 챔피언에겐 거의 안 맞아요");
  });
});

describe("gradeFromScoreSigma", () => {
  it("cuts S A B C D at 1.5 and 0.5 sigma", () => {
    expect(gradeFromScoreSigma(1.5)).toBe("S");
    expect(gradeFromScoreSigma(0.5)).toBe("A");
    expect(gradeFromScoreSigma(0)).toBe("B");
    expect(gradeFromScoreSigma(-0.5)).toBe("B");
    expect(gradeFromScoreSigma(-0.51)).toBe("C");
    expect(gradeFromScoreSigma(-1.5)).toBe("C");
    expect(gradeFromScoreSigma(-1.51)).toBe("D");
  });
});
