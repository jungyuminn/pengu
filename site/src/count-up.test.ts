import { describe, expect, it } from "vitest";
import { easeInOutCubic, formatCount } from "./count-up";

describe("formatCount", () => {
  it("grows digits and commas with the value", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(108442)).toBe("108,442");
    expect(formatCount(11178970)).toBe("11,178,970");
  });
});

describe("easeInOutCubic", () => {
  it("moves less than half by a quarter of the way", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.25)).toBeLessThan(0.2);
    expect(easeInOutCubic(0.5)).toBe(0.5);
  });
});
