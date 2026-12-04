import { describe, expect, it } from "vitest";
import { clusterItemBuilds } from "./item-builds";

const NASHOR = 3115;
const LICH = 3100;
const DCAP = 3089;
const SHADOW = 4645;
const KRAKEN = 6672;
const IE = 3031;
const LDR = 3036;
const TRINITY = 3078;
const CLEAVER = 3071;
const STERAK = 3053;

function repeat(items: number[], n: number): number[][] {
  return Array.from({ length: n }, () => items);
}

describe("clusterItemBuilds", () => {
  it("splits Katarina-style AP and AD bags", () => {
    const builds = clusterItemBuilds([
      ...repeat([NASHOR, LICH, DCAP], 50),
      ...repeat([NASHOR, LICH, SHADOW], 30),
      ...repeat([KRAKEN, IE, LDR], 40),
      ...repeat([KRAKEN, IE, 6676], 20),
    ]);
    expect(builds).toHaveLength(2);
    expect(builds[0]?.items).toEqual(expect.arrayContaining([NASHOR, LICH]));
    expect(builds[1]?.items).toEqual(expect.arrayContaining([KRAKEN, IE]));
    expect(builds[0]?.signature).not.toBe(builds[1]?.signature);
  });

  it("splits Xin-style bruiser and damage bags", () => {
    const builds = clusterItemBuilds([
      ...repeat([TRINITY, CLEAVER, STERAK], 45),
      ...repeat([TRINITY, CLEAVER, 6333], 25),
      ...repeat([KRAKEN, IE, LDR], 40),
    ]);
    expect(builds).toHaveLength(2);
    expect(builds.some((row) => row.items.includes(TRINITY))).toBe(true);
    expect(builds.some((row) => row.items.includes(KRAKEN))).toBe(true);
  });

  it("keeps one build when the second path is rare", () => {
    const builds = clusterItemBuilds([
      ...repeat([NASHOR, LICH, DCAP], 90),
      ...repeat([KRAKEN, IE, LDR], 10),
    ]);
    expect(builds).toHaveLength(1);
    expect(builds[0]?.items).toEqual(expect.arrayContaining([NASHOR, LICH]));
  });

  it("ignores boots and empty bags", () => {
    expect(clusterItemBuilds([[3006, 2003], []])).toEqual([]);
  });
});
