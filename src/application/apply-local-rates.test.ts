import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { ChampionDetail } from "../domain/champion-detail";
import type { CollectionRates } from "../domain/collection-rates";
import { applyLocalChampionDetail, applyLocalRates } from "./apply-local-rates";

const identity: StatsSnapshot = {
  patch: "16.23",
  source: "aramgg",
  syncedAt: "2026-11-01T00:00:00.000Z",
  attribution: "Data: aramgg.com",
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
};

describe("applyLocalRates", () => {
  it("keeps aramgg names and swaps win rates from the collection", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");

    expect(snapshot.source).toBe("local");
    expect(snapshot.attribution).toBe("로컬 수집");
    expect(snapshot.games).toBe(100);
    expect(snapshot.champions[0]).toMatchObject({ names: { ko: "뽀삐" }, winRate: 60, pickRate: 50, grade: "A" });
    expect(snapshot.champions[1]).toMatchObject({ names: { ko: "오공" }, winRate: 50, grade: "C" });
    expect(snapshot.champions[2]).toMatchObject({ names: { ko: "희귀챔" }, winRate: 90, grade: "C" });
    expect(snapshot.augments[0]).toMatchObject({ names: { ko: "거인" }, winRate: 60, sample: 80, grade: "A" });
    expect(snapshot.augments[1]).toMatchObject({ names: { ko: "벌이다" }, winRate: 50, grade: "C" });
    expect(snapshot.augments[2]).toMatchObject({ names: { ko: "희귀" }, winRate: 90, grade: "C" });
  });

  it("rewrites champion-detail augment rows without touching core items", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const detail = applyLocalChampionDetail(sampleDetail(), rates, snapshot);

    expect(detail.coreItems).toEqual([{ name: "강철심장", iconUrl: null }]);
    expect(detail.grade).toBe("A");
    expect(detail.winRate).toBe(60);
    expect(detail.augments[0]).toMatchObject({ name: "거인", winRate: 70, pickRate: 40, grade: "A" });
    expect(detail.augments[1]).toMatchObject({ name: "희귀", winRate: 100, grade: "C" });
    expect(detail.augments[2]).toMatchObject({ name: "벌이다", winRate: 50, grade: "C" });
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
          champion(3, "희귀챔", "S", 1, 70),
          ...fillers.map((row) => champion(row.id, row.name, "B", 8, 50)),
        ],
      },
      {
        ...rates,
        champions: [
          { champion: 1, appearances: 40, wins: 28 },
          { champion: 2, appearances: 10000, wins: 5500 },
          { champion: 3, appearances: 10, wins: 9 },
          ...fillers.map((row) => ({ champion: row.id, appearances: 10000, wins: 5000 })),
        ],
      },
      "2026-11-28T00:00:00.000Z",
    );
    expect(snapshot.champions.find((row) => row.names.ko === "긴55")).toMatchObject({ winRate: 55, grade: "S" });
    expect(snapshot.champions.find((row) => row.names.ko === "짧은70")?.grade).not.toBe("S");
  });

  it("sorts champion-detail augments by grade then win rate", () => {
    const snapshot = applyLocalRates(identity, rates, "2026-11-28T00:00:00.000Z");
    const shuffled = sampleDetail();
    shuffled.augments = [shuffled.augments[2]!, shuffled.augments[1]!, shuffled.augments[0]!];
    const detail = applyLocalChampionDetail(shuffled, rates, snapshot);
    expect(detail.augments.map((row) => row.name)).toEqual(["거인", "희귀", "벌이다"]);
  });
});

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

function augment(id: number, name: string, grade: "S" | "A" | "B" | "C", pickRate: number, winRate: number) {
  return {
    id: String(id),
    numericId: id,
    names: { ko: name, en: name },
    rarity: "gold" as const,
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
    startingItems: [],
    summoners: [],
    skillOrder: "QWE",
    trios: [],
  };
}
