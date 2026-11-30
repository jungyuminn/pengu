import { describe, expect, it } from "vitest";
import type { ChampionStat } from "../domain/champion";
import { championTiers } from "./champion-tiers";

function champ(partial: Partial<ChampionStat> & Pick<ChampionStat, "id" | "grade">): ChampionStat {
  return {
    key: "X",
    names: { ko: String(partial.id), en: "X" },
    title: "",
    iconUrl: null,
    pickRate: 0,
    winRate: null,
    ...partial,
  };
}

describe("championTiers", () => {
  it("groups by grade and keeps list order inside each grade", () => {
    const groups = championTiers([
      champ({ id: 223, grade: "S", pickRate: 15.58 }),
      champ({ id: 17, grade: "S", pickRate: 15.71 }),
      champ({ id: 1, grade: "A", pickRate: 10 }),
      champ({ id: 9, grade: "D", pickRate: 2 }),
    ]);

    expect(groups.map((group) => group.grade)).toEqual(["S", "A", "D"]);
    expect(groups[0]?.champions.map((item) => item.id)).toEqual([223, 17]);
  });

  it("orders every champion by score when scores exist", () => {
    const groups = championTiers([
      champ({ id: 1, grade: "S", winRate: 60, score: 51 }),
      champ({ id: 2, grade: "A", winRate: 55, score: 54 }),
    ]);
    expect(groups.flatMap((group) => group.champions.map((item) => item.id))).toEqual([2, 1]);
  });
});

