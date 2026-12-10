import { describe, expect, it } from "vitest";
import { countStart, easeOut, formatCount } from "./count-up";

describe("formatCount", () => {
  it("grows digits and commas with the value", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(108442)).toBe("108,442");
    expect(formatCount(11178970)).toBe("11,178,970");
  });
});

describe("countStart", () => {
  it("starts on the same digit width so the millions place is not blank", () => {
    expect(countStart(0)).toBe(0);
    expect(countStart(9)).toBe(0);
    expect(countStart(2752500)).toBe(1000000);
    expect(countStart(11178970)).toBe(10000000);
    expect(formatCount(countStart(2752500)).length).toBe(formatCount(2752500).length);
  });
});

describe("easeOut", () => {
  it("keeps the last stretch moving, then stops on the target", () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeCloseTo(0.58, 2);
    expect(easeOut(0.85)).toBeLessThan(0.93);
    expect(easeOut(0.7)).toBeGreaterThan(easeOut(0.5));
    expect(easeOut(0.99)).toBeLessThanOrEqual(1);
  });
});
