import { describe, expect, it } from "vitest";
import { mergeIdentity } from "./merge-identity";

describe("mergeIdentity", () => {
  it("names collected ids from the game catalog and does not dump unused rows", () => {
    const merged = mergeIdentity(
      {
        champions: [champ(1, "뽀삐"), champ(99, "아리")],
        augments: [aug(11, "거인"), aug(88, "안쓴증강")],
      },
      {
        champions: [champ(1, "옛뽀삐"), champ(2, "오공")],
        augments: [aug(11, "옛거인")],
      },
      {
        patch: "16.23",
        games: 1,
        champions: [
          { champion: 1, appearances: 1, wins: 1 },
          { champion: 9, appearances: 1, wins: 0 },
        ],
        augments: [
          { augment: 11, holders: 1, wins: 1, matches: 1 },
          { augment: 14, holders: 1, wins: 0, matches: 1 },
          { augment: 3176, holders: 8, wins: 4, matches: 8 },
        ],
        championAugments: [],
      },
    );
    expect(merged?.champions.map((row) => row.id).sort((a, b) => a - b)).toEqual([1, 9]);
    expect(merged?.champions.find((row) => row.id === 1)?.names.ko).toBe("뽀삐");
    expect(merged?.champions.find((row) => row.id === 9)?.names.ko).toBe("#9");
    expect(merged?.augments.map((row) => row.numericId).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([11, 14]);
    expect(merged?.augments.find((row) => row.numericId === 11)?.names.ko).toBe("거인");
    expect(merged?.augments.find((row) => row.numericId === 14)?.names.ko).toBe("#14");
  });
});

function champ(id: number, name: string) {
  return {
    id,
    key: name,
    names: { ko: name, en: name },
    title: "",
    iconUrl: null,
    grade: "B" as const,
    pickRate: null,
    winRate: null,
  };
}

function aug(id: number, name: string) {
  return {
    id: String(id),
    numericId: id,
    names: { ko: name, en: name },
    rarity: "gold" as const,
    grade: "B" as const,
    pickRate: null,
    winRate: null,
    sample: null,
  };
}
