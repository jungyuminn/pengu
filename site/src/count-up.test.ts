import { describe, expect, it } from "vitest";
import { easeOutCubic, formatCount } from "./count-up";

describe("formatCount", () => {
  it("grows digits and commas with the value", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(108442)).toBe("108,442");
    expect(formatCount(11178970)).toBe("11,178,970");
  });
});

describe("easeOutCubic", () => {
  it("moves most of the way early and settles at the end", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.8);
  });
});
