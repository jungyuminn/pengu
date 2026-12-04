import { describe, expect, it } from "vitest";
import { appearancesLabel, inferredSample, sampleCountLabel } from "./sample-count";

describe("inferredSample", () => {
  it("keeps an explicit appearance count", () => {
    expect(inferredSample(50, 4.1, 1212)).toBe(50);
  });

  it("recovers appearances from pick rate when sample is missing", () => {
    expect(inferredSample(null, 50, 100)).toBe(50);
    expect(inferredSample(undefined, 4.1, 1_212_138)).toBe(49698);
  });
});

describe("sampleCountLabel", () => {
  it("scales collected games for the headline", () => {
    expect(sampleCountLabel(1212138)).toBe("12,121,380건");
  });
});

describe("appearancesLabel", () => {
  it("does not scale a champion appearance count", () => {
    expect(appearancesLabel(49698)).toBe("49,698");
  });
});
