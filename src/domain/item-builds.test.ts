import { describe, expect, it } from "vitest";
import { classifyBuilds, itemDirection } from "./build-directions";
import { Style } from "./item-build-catalog";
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
      ...repeat([NASHOR, LICH, DCAP, 4646, 3157], 50),
      ...repeat([NASHOR, LICH, SHADOW, 4646, 3157], 30),
      ...repeat([KRAKEN, IE, LDR, 3153, 3124], 40),
      ...repeat([KRAKEN, IE, 6676, 3153, 3124], 20),
    ]);
    expect(builds).toHaveLength(2);
    expect(builds[0]?.items).toEqual(expect.arrayContaining([NASHOR, LICH]));
    expect(builds[1]?.items).toEqual(expect.arrayContaining([KRAKEN, IE]));
    expect(builds[0]?.signature).not.toBe(builds[1]?.signature);
  });

  it("splits Xin-style bruiser and damage bags", () => {
    const builds = clusterItemBuilds([
      ...repeat([TRINITY, CLEAVER, STERAK, 6610, 6692], 45),
      ...repeat([TRINITY, CLEAVER, 6333, 6610, 6692], 25),
      ...repeat([KRAKEN, IE, LDR, 3153, 3124], 40),
    ]);
    expect(builds).toHaveLength(2);
    expect(builds.some((row) => row.items.includes(TRINITY))).toBe(true);
    expect(builds.some((row) => row.items.includes(KRAKEN))).toBe(true);
  });

  it("keeps one build when the second path is rare", () => {
    const builds = clusterItemBuilds([
      ...repeat([NASHOR, LICH, DCAP, 4646, 3157], 90),
      ...repeat([KRAKEN, IE, LDR, 3153, 3124], 10),
    ]);
    expect(builds).toHaveLength(1);
    expect(builds[0]?.items).toEqual(expect.arrayContaining([NASHOR, LICH]));
  });

  it("ignores boots and empty bags", () => {
    expect(clusterItemBuilds([[3006, 2003], []])).toEqual([]);
  });

  it("uses the observed six-item set, never filling from a different inventory", () => {
    const full = [3084, 3083, 3075, 3065, 3143, 2504];
    const [build] = clusterItemBuilds([...repeat(full, 30), ...repeat([3084, 3083, 3075, 3065, 3006], 100)]);
    expect(build?.items[0]).toBe(3084);
    expect(new Set(build?.items)).toEqual(new Set(full));
    expect(build?.eligible).toBe(30);
  });

  it("separates Jarvan's bruiser and penetration inventories, without counting tied hybrids twice", () => {
    const builds = clusterItemBuilds([
      ...repeat([6610, 6333, 3053, 3161, 6692, 1036], 20),
      ...repeat([6696, 126697, 6676, 6699, 6698], 15),
      ...repeat([6610, 6696, 3053, 6698, 994403], 5),
    ]);
    expect(builds.map(b => [b.label, b.holders, b.eligible])).toEqual([
      ["브루저", 20, 40], ["방관", 15, 40],
    ]);
    expect(builds[0]?.items).not.toContain(1036);
  });

  it("reads a short Kraken or Gunblade bag as that direction", () => {
    expect(itemDirection([KRAKEN])).toBe(Style.Attack);
    expect(itemDirection([KRAKEN, 3006])).toBe(Style.Attack);
    expect(itemDirection([3146])).toBe(Style.AP);
    expect(itemDirection([KRAKEN, IE, LDR])).toBe(Style.Attack);
    expect(itemDirection([])).toBe(Style.Mixed);
  });

  it("ranks scored directions by extra wins, not pick volume", () => {
    const ap = [NASHOR, LICH, DCAP, 4646, 3157];
    const ad = [KRAKEN, IE, LDR, 3153, 3124];
    const builds = classifyBuilds(
      [...repeat(ap, 80), ...repeat(ad, 40)].map((items) => ({ items, n: 1 })),
      new Map([
        [Style.AP, { n: 80, wins: 40 }],
        [Style.Attack, { n: 40, wins: 28 }],
      ]),
    );
    expect(builds.map((row) => row.label)).toEqual(["AD 평타", "AP"]);
  });

  it("ranks Corki's majority AD path first against a tiny higher-win lethality pocket", () => {
    const ad = [IE, 3508, LDR, 3072, 6676];
    const fighter = [TRINITY, 2517, IE, 3042, 6676];
    const lethality = [6695, 6676, IE, 3042, TRINITY];
    const builds = classifyBuilds(
      [...repeat(ad, 5), ...repeat(fighter, 5), ...repeat(lethality, 5)].map((items) => ({ items, n: 1 })),
      new Map([
        [Style.Attack, { n: 49848, wins: 25841 }],
        [Style.Fighter, { n: 12545, wins: 6448 }],
        [Style.Lethality, { n: 3263, wins: 1733 }],
        [Style.Mixed, { n: 42086, wins: 21573 }],
      ]),
    );
    expect(builds.map((row) => row.label)).toEqual(["AD 평타", "방관", "브루저"]);
  });

  it("keeps armor and MR responses within the same tank path", () => {
    const bags = [...repeat([3084, 3083, 3075, 3143, 3110], 30), ...repeat([3084, 3083, 3065, 6664, 2504], 25)];
    const [tank, other] = clusterItemBuilds(bags);
    expect(other).toBeUndefined();
    expect(tank).toMatchObject({ label: "탱커", holders: 55, signature: 3084 });
    expect(tank?.items).toHaveLength(5);
    expect(bags.some(bag => tank!.items.every(id => bag.includes(id)))).toBe(true);
    expect(clusterItemBuilds(bags.reverse())).toEqual([tank]);
  });
});
