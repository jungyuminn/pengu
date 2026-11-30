import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { ChampionDetail } from "../domain/champion-detail";
import { CHAMPION_DETAIL_SCHEMA } from "./champion-detail-freshness";
import { LoadChampionDetail } from "./load-champion-detail";

describe("LoadChampionDetail", () => {
  it("reads a fresh local champion file", async () => {
    const load = new LoadChampionDetail(
      {
        read: async () => ({ syncedAt: "2020-01-01T00:00:00.000Z", schema: CHAMPION_DETAIL_SCHEMA, detail: detail(1) }),
        write: async () => undefined,
      },
      { read: async () => snapshot(), write: async () => undefined },
    );

    expect(await load.execute(1)).toMatchObject({ name: "1" });
  });

  it("does not use a leftover remote snapshot", async () => {
    const load = new LoadChampionDetail(
      {
        read: async () => ({ syncedAt: new Date().toISOString(), schema: CHAMPION_DETAIL_SCHEMA, detail: detail(1) }),
        write: async () => undefined,
      },
      { read: async () => leftover(), write: async () => undefined },
    );

    await expect(load.execute(1)).rejects.toThrow("로컬 수집 통계가 없습니다.");
  });

  it("throws when the local detail file is missing", async () => {
    const load = new LoadChampionDetail(
      { read: async () => null, write: async () => undefined },
      { read: async () => snapshot(), write: async () => undefined },
    );

    await expect(load.execute(1)).rejects.toThrow("로컬 수집 상세가 없습니다");
  });
});

function leftover(): StatsSnapshot {
  return { ...snapshot(), source: "stale" } as StatsSnapshot;
}

function snapshot(): StatsSnapshot {
  return {
    patch: "16.23",
    source: "local",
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
