import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { ChampionDetail } from "../domain/champion-detail";
import type { CollectionRates } from "../domain/collection-rates";
import { applyLocalChampionDetail, applyLocalRates } from "./apply-local-rates";

const identity: StatsSnapshot = {
  patch: "16.23",
  source: "local",
  syncedAt: "2026-11-01T00:00:00.000Z",
  attribution: "로컬 수집",
  augments: [
    augment(11, "거인", "S", 40, 55),
    augment(12, "벌이다", "A", 30, 51),
    augment(13, "희귀", "S", 20, 60),
  ],
  champions: [
    champion(1, "뽀삐", "S", 10, 52),
    champion(2, "오공", "A", 8, 51),
    champion(3, "희귀챔", "S", 1, 70),
  ],
};

const rates: CollectionRates = {
  patch: "16.23",
  games: 100,
  champions: [
    { champion: 1, appearances: 50, wins: 30 },
    { champion: 2, appearances: 50, wins: 25 },
    { champion: 3, appearances: 10, wins: 9 },
  ],
  augments: [
    { augment: 11, holders: 80, wins: 48, matches: 80 },
    { augment: 12, holders: 80, wins: 40, matches: 80 },
    { augment: 13, holders: 10, wins: 9, matches: 10 },
  ],
  championAugments: [
    { champion: 1, augment: 11, holders: 20, wins: 14, matches: 20 },
    { champion: 1, augment: 12, holders: 20, wins: 10, matches: 20 },
    { champion: 1, augment: 13, holders: 2, wins: 2, matches: 2 },
  ],
  championSpells: [
    { champion: 1, spellA: 4, spellB: 32, holders: 40 },
    { champion: 1, spellA: 6, spellB: 32, holders: 8 },
  ],
  championItems: [
    { champion: 1, item: 3006, holders: 50 },
    { champion: 1, item: 3078, holders: 40 },
    { champion: 1, item: 3084, holders: 30 },
  ],
};

describe("applyLocalRates", () => {
  it("keeps catalog names and swaps win rates from the collection", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");

    expect(snapshot.source).toBe("local");
    expect(snapshot.attribution).toBe("로컬 수집");
    expect(snapshot.games).toBe(100);
    expect(snapshot.champions[0]).toMatchObject({ names: { ko: "뽀삐" }, winRate: 60, pickRate: 50, sample: 50 });
    expect(snapshot.champions[1]).toMatchObject({ names: { ko: "오공" }, winRate: 50 });
    expect(snapshot.champions[2]).toMatchObject({ names: { ko: "희귀챔" }, winRate: 90 });
    expect(scoreOf(snapshot.champions, "희귀챔")).toBeGreaterThan(scoreOf(snapshot.champions, "뽀삐"));
    expect(scoreOf(snapshot.champions, "뽀삐")).toBeGreaterThan(scoreOf(snapshot.champions, "오공"));
    expect(snapshot.augments[0]).toMatchObject({ names: { ko: "거인" }, winRate: 60, sample: 80 });
    expect(snapshot.augments[1]).toMatchObject({ names: { ko: "벌이다" }, winRate: 50 });
    expect(snapshot.augments[2]).toMatchObject({ names: { ko: "희귀" }, winRate: 90 });
    expect(scoreOf(snapshot.augments, "희귀")).toBeGreaterThan(scoreOf(snapshot.augments, "거인"));
  });

  it("grades augments inside each rarity", () => {
    const snapshot = applyLocalRates(
      {
        ...identity,
        augments: [
          augment(11, "거인", "S", 40, 55, "gold"),
          augment(12, "벌이다", "A", 30, 51, "gold"),
          augment(13, "희귀", "S", 20, 60, "prismatic"),
        ],
      },
      rates,
      "2026-11-28T00:00:00.000Z",
    );
    expect(snapshot.augments.find((row) => row.names.ko === "희귀")?.grade).toBe("B");
    expect(snapshot.augments.find((row) => row.names.ko === "거인")?.grade).toBe("S");
  });

  it("rewrites champion-detail augment rows and collected core items", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const detail = applyLocalChampionDetail(
      sampleDetail(),
      rates,
      snapshot,
      new Map([[1, "Q > W > E"]]),
    );

    expect(detail.coreItems.map((row) => row.id)).toEqual([3078, 3084]);
    expect(detail.itemBuilds?.map((row) => row.items.map((item) => item.id))).toEqual([[3078, 3084]]);
    expect(detail.grade).toBe(snapshot.champions[0]?.grade);
    expect(detail.winRate).toBe(60);
    expect(detail.sample).toBe(50);
    expect(detail.augments.map((row) => row.name)).toEqual(["희귀", "거인", "벌이다"]);
    expect(detail.augments[0]).toMatchObject({ name: "희귀", winRate: 100 });
    expect(detail.augments[1]).toMatchObject({ name: "거인", winRate: 70, pickRate: 40 });
    expect(detail.augments[2]).toMatchObject({ name: "벌이다", winRate: 50 });
    expect(detail.summoners.map((row) => row.id)).toEqual([32, 4]);
    expect(detail.startingItems).toEqual([]);
    expect(detail.skillOrder).toBe("Q > W > E");
    expect(detail.trios).toEqual([]);
  });

  it("keeps the main core and extra item paths from clustered bags", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const detail = applyLocalChampionDetail(sampleDetail(), {
      ...rates,
      championBuilds: [
        { champion: 1, signature: 3115, items: [3115, 3100, 3089], holders: 80 },
        { champion: 1, signature: 6672, items: [6672, 3031, 3036], holders: 40 },
      ],
    }, snapshot);
    expect(detail.coreItems.map((row) => row.id)).toEqual([3115, 3100, 3089]);
    expect(detail.itemBuilds?.map((row) => row.id)).toEqual([3115, 6672]);
    expect(detail.itemBuilds?.[1]?.items.map((row) => row.id)).toEqual([6672, 3031, 3036]);
  });

  it("lists the extra-win item path first when direction rates exist", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const detail = applyLocalChampionDetail(sampleDetail(), {
      ...rates,
      championBuilds: [
        { champion: 1, signature: 3115, items: [3115, 3100, 3089], holders: 80, winRate: 50, pickRate: 66.7 },
        { champion: 1, signature: 6672, items: [6672, 3031, 3036], holders: 40, winRate: 70, pickRate: 33.3 },
      ],
    }, snapshot);
    expect(detail.itemBuilds?.map((row) => row.id)).toEqual([6672, 3115]);
    expect(detail.coreItems.map((row) => row.id)).toEqual([6672, 3031, 3036]);
  });

  it("does not bury the majority build under a tiny higher-win pocket", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    snapshot.champions[0]!.winRate = 51.6;
    const detail = applyLocalChampionDetail(sampleDetail(), {
      ...rates,
      championBuilds: [
        { champion: 1, signature: 6695, items: [6695], holders: 3263, winRate: 53.11, pickRate: 3.03, label: "방관" },
        { champion: 1, signature: 3078, items: [3078], holders: 12545, winRate: 51.4, pickRate: 11.64, label: "브루저" },
        { champion: 1, signature: 3031, items: [3031], holders: 49848, winRate: 51.84, pickRate: 46.27, label: "AD" },
      ],
    }, snapshot);
    expect(detail.itemBuilds?.map((row) => row.label)).toEqual(["AD", "방관", "브루저"]);
  });

  it("does not put a tiny below-mean tank above the majority bruiser path", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    snapshot.champions[0]!.winRate = 52.1;
    const detail = applyLocalChampionDetail(sampleDetail(), {
      ...rates,
      championBuilds: [
        { champion: 1, signature: 6699, items: [6699], holders: 246, winRate: 52.85, pickRate: 28.5, label: "방관" },
        { champion: 1, signature: 3084, items: [3084], holders: 37, winRate: 48.65, pickRate: 4.3, label: "탱커" },
        { champion: 1, signature: 6610, items: [6610], holders: 366, winRate: 51.37, pickRate: 42.4, label: "브루저" },
      ],
    }, snapshot);
    expect(detail.itemBuilds?.map((row) => row.label)).toEqual(["방관", "브루저", "탱커"]);
  });

  it("drops personal skill upgrades from champion-detail tables", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const detail = applyLocalChampionDetail(sampleDetail(), {
      ...rates,
      championAugments: [
        ...rates.championAugments,
        { champion: 1, augment: 3170, holders: 20, wins: 18, matches: 20 },
        { champion: 1, augment: 3176, holders: 25, wins: 16, matches: 25 },
      ],
    }, snapshot);
    expect(detail.augments.map((row) => row.name)).toEqual(["희귀", "거인", "벌이다"]);
    expect(detail.augments.some((row) => row.id === 3170 || row.id === 3176)).toBe(false);
  });

  it("drops leftover starting items and skill order when none is frozen", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const detail = applyLocalChampionDetail(sampleDetail(), rates, snapshot);
    expect(detail.startingItems).toEqual([]);
    expect(detail.skillOrder).toBe("");
  });

  it("ranks a short 70% sample below a long 55% sample", () => {
    const fillers = Array.from({ length: 30 }, (_, index) => ({
      id: 10 + index,
      name: `평균${index}`,
    }));
    const snapshot = applyLocalRates(
      {
        ...identity,
        champions: [
          champion(1, "짧은70", "S", 10, 70),
          champion(2, "긴55", "A", 8, 55),
          ...fillers.map((row) => champion(row.id, row.name, "B", 8, 50)),
        ],
      },
      {
        ...rates,
        champions: [
          { champion: 1, appearances: 40, wins: 28 },
          { champion: 2, appearances: 10000, wins: 5500 },
          ...fillers.map((row) => ({ champion: row.id, appearances: 10000, wins: 5000 })),
        ],
      },
      "2026-11-28T00:00:00.000Z",
    );
    const long = snapshot.champions.find((row) => row.names.ko === "긴55");
    const short = snapshot.champions.find((row) => row.names.ko === "짧은70");
    expect(short).toMatchObject({ winRate: 70, grade: "S" });
    expect(long).toMatchObject({ winRate: 55 });
    expect(long?.score ?? 0).toBeGreaterThan(short?.score ?? 0);
  });

  it("sorts champion-detail augments by extra wins", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const shuffled = sampleDetail();
    shuffled.augments = [shuffled.augments[2]!, shuffled.augments[1]!, shuffled.augments[0]!];
    const detail = applyLocalChampionDetail(shuffled, rates, snapshot);
    expect(detail.augments.map((row) => row.name)).toEqual(["희귀", "거인", "벌이다"]);
  });

  it("lists collected champion augments even when the cached page omitted them", () => {
    const snapshot = applyLocalRates(
      {
        ...identity,
        augments: [...identity.augments, augment(14, "유레카", "B", 10, 50, "prismatic")],
      },
      {
        ...rates,
        championAugments: [...rates.championAugments, { champion: 1, augment: 14, holders: 8, wins: 5, matches: 8 }],
      },
      "2026-11-28T00:00:00.000Z",
    );
    const slim = sampleDetail();
    slim.augments = slim.augments.filter((row) => row.id === 11);
    const detail = applyLocalChampionDetail(slim, {
      ...rates,
      championAugments: [...rates.championAugments, { champion: 1, augment: 14, holders: 8, wins: 5, matches: 8 }],
    }, snapshot);
    expect(detail.augments.map((row) => row.name).sort()).toEqual(["거인", "벌이다", "유레카", "희귀"]);
    expect(detail.augments.find((row) => row.name === "유레카")).toMatchObject({
      rarity: "prismatic",
      winRate: 62.5,
    });
  });
});

function scoreOf(rows: Array<{ names: { ko: string }; score?: number | null }>, name: string): number {
  return rows.find((row) => row.names.ko === name)?.score ?? Number.NEGATIVE_INFINITY;
}

function champion(id: number, name: string, grade: "S" | "A" | "B" | "C", pickRate: number, winRate: number) {
  return {
    id,
    key: name,
    names: { ko: name, en: name },
    title: "",
    iconUrl: `https://example/${id}.png`,
    grade,
    pickRate,
    winRate,
  };
}

function augment(
  id: number,
  name: string,
  grade: "S" | "A" | "B" | "C",
  pickRate: number,
  winRate: number,
  rarity: "silver" | "gold" | "prismatic" = "gold",
) {
  return {
    id: String(id),
    numericId: id,
    names: { ko: name, en: name },
    rarity,
    grade,
    pickRate,
    winRate,
    sample: 100,
  };
}

function sampleDetail(): ChampionDetail {
  return {
    id: 1,
    name: "뽀삐",
    title: "",
    key: "Poppy",
    iconUrl: null,
    roles: [],
    grade: "A",
    pickRate: 8,
    winRate: 51,
    patch: "16.23",
    augments: [
      { id: 11, name: "거인", grade: "S", rarity: "gold", pickRate: 40, winRate: 55, iconUrl: null },
      { id: 12, name: "벌이다", grade: "A", rarity: "gold", pickRate: 30, winRate: 51, iconUrl: null },
      { id: 13, name: "희귀", grade: "S", rarity: "gold", pickRate: 20, winRate: 60, iconUrl: null },
    ],
    coreItems: [{ name: "강철심장", iconUrl: null }],
    startingItems: [{ name: "원기 회복의 구슬", iconUrl: null }],
    summoners: [{ name: "점멸", iconUrl: null }, { name: "점화", iconUrl: null }],
    skillOrder: "QWE",
    trios: [{ ids: [99], names: ["옛조합"], icons: [], winRate: 99 }],
  };
}
