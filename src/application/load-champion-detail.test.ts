import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { ChampionDetail } from "../domain/champion-detail";
import { CHAMPION_DETAIL_SCHEMA } from "./champion-detail-freshness";
import { LoadChampionDetail } from "./load-champion-detail";

describe("LoadChampionDetail", () => {
  it("does not fetch aramgg while local stats are active", async () => {
    let fetches = 0;
    const load = new LoadChampionDetail(
      {
        fetch: async () => {
          fetches += 1;
          return detail(1);
        },
        fetchBulk: async () => [],
      },
      {
        read: async () => ({ syncedAt: "2020-01-01T00:00:00.000Z", schema: CHAMPION_DETAIL_SCHEMA, detail: detail(1) }),
        write: async () => undefined,
      },
      { read: async () => snapshot("local"), write: async () => undefined },
    );

    const loaded = await load.execute(1);
    expect(fetches).toBe(0);
    expect(loaded.name).toBe("1");
  });

  it("still fetches aramgg when the catalog cache is the source", async () => {
    let fetches = 0;
    const load = new LoadChampionDetail(
      {
        fetch: async () => {
          fetches += 1;
          return detail(2);
        },
        fetchBulk: async () => [],
      },
      {
        read: async () => null,
        write: async () => undefined,
      },
      { read: async () => snapshot("aramgg"), write: async () => undefined },
    );

    expect(await load.execute(2)).toMatchObject({ id: 2 });
    expect(fetches).toBe(1);
  });
});

function snapshot(source: "aramgg" | "local"): StatsSnapshot {
  return {
    patch: "16.23",
    source,
    syncedAt: new Date().toISOString(),
    attribution: "test",
    augments: [],
    champions: [
      {
        id: 1,
        key: "1",
        names: { ko: "1", en: "1" },
        title: "",
        iconUrl: null,
        grade: "S",
        pickRate: 1,
        winRate: 50,
      },
    ],
  };
}

function detail(id: number): ChampionDetail {
  return {
    id,
    name: String(id),
    title: "",
    key: String(id),
    iconUrl: null,
    roles: [],
    grade: "S",
    pickRate: 1,
    winRate: 50,
    patch: "16.23",
    augments: [
      { id: 1, name: "거인", grade: "S", rarity: "prismatic", pickRate: 1, winRate: 50, iconUrl: null },
    ],
    coreItems: [{ name: "강철심장", iconUrl: null }],
    startingItems: [],
    summoners: [{ name: "점멸", iconUrl: null }],
    skillOrder: "",
    trios: [],
  };
}
