import { describe, expect, it } from "vitest";
import type { ChampionDetail } from "../domain/champion-detail";
import { ChampionSpellPairs } from "./champion-spell-pairs";

describe("ChampionSpellPairs", () => {
  it("returns the collected summoner pair", async () => {
    const pairs = new ChampionSpellPairs({
      execute: async () => detail({ summoners: [{ id: 32, name: "표식", iconUrl: null }, { id: 4, name: "점멸", iconUrl: null }] }),
    });

    await expect(pairs.pairFor(157)).resolves.toEqual([32, 4]);
  });

  it("returns nothing when the detail is missing", async () => {
    const pairs = new ChampionSpellPairs({
      execute: async () => {
        throw new Error("로컬 수집 상세가 없습니다.");
      },
    });

    await expect(pairs.pairFor(157)).resolves.toBeNull();
  });
});

function detail(partial: Partial<ChampionDetail>): ChampionDetail {
  return {
    id: 157,
    name: "야스오",
    title: "",
    key: "Yasuo",
    iconUrl: null,
    roles: [],
    grade: "A",
    pickRate: null,
    winRate: null,
    patch: "16.23",
    augments: [],
    coreItems: [],
    startingItems: [],
    summoners: [],
    skillOrder: "",
    trios: [],
    ...partial,
  };
}
