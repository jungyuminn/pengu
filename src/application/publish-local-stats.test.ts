import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { ChampionDetail } from "../domain/champion-detail";
import type { CollectionRates } from "../domain/collection-rates";
import { CHAMPION_DETAIL_SCHEMA } from "./champion-detail-freshness";
import { PublishLocalStats } from "./publish-local-stats";
import type { CachedChampionDetail } from "./ports";

describe("PublishLocalStats", () => {
  it("overlays collection rates onto cached aramgg identity", async () => {
    const identity = snapshot();
    const details = new Map<number, CachedChampionDetail>([[1, cached(detail(1))]]);
    let written: StatsSnapshot | null = identity;
    const rates: CollectionRates = {
      patch: "16.23",
      games: 100,
      champions: [{ champion: 1, appearances: 50, wins: 30 }],
      augments: [{ augment: 11, holders: 80, wins: 48, matches: 80 }],
      championAugments: [{ champion: 1, augment: 11, holders: 20, wins: 14, matches: 20 }],
    };

    const result = await new PublishLocalStats(
      { latestPatch: () => "16.23", rates: () => rates },
      {
        read: async () => written,
        write: async (next) => {
          written = next;
        },
      },
      {
        list: async () => [...details.keys()],
        read: async (id) => details.get(id) ?? null,
        write: async (id, next) => {
          details.set(id, { syncedAt: "now", schema: CHAMPION_DETAIL_SCHEMA, detail: next });
        },
      },
    ).execute();

    expect(result.source).toBe("local");
    expect(result.games).toBe(100);
    expect(result.champions[0]?.winRate).toBe(60);
    expect(result.champions[0]?.names.ko).toBe("뽀삐");
    expect(details.get(1)?.detail.winRate).toBe(60);
    expect(details.get(1)?.detail.coreItems).toEqual([{ name: "강철심장", iconUrl: null }]);
    expect(details.get(1)?.detail.augments[0]?.winRate).toBe(70);
  });

  it("asks for an aramgg cache before swapping", async () => {
    const publish = new PublishLocalStats(
      { latestPatch: () => "16.23", rates: () => emptyRates() },
      { read: async () => null, write: async () => undefined },
      { list: async () => [], read: async () => null, write: async () => undefined },
    );
    await expect(publish.execute()).rejects.toThrow("Pengu 통계 캐시가 없습니다");
  });
});

function snapshot(): StatsSnapshot {
  return {
    patch: "16.23",
    source: "aramgg",
    syncedAt: "2026-11-01T00:00:00.000Z",
    attribution: "Data: aramgg.com",
    augments: [
      {
        id: "11",
        numericId: 11,
        names: { ko: "거인", en: "Giant" },
        rarity: "gold",
        grade: "S",
        pickRate: 40,
        winRate: 55,
        sample: 100,
      },
    ],
    champions: [
      {
        id: 1,
        key: "Poppy",
        names: { ko: "뽀삐", en: "Poppy" },
        title: "",
        iconUrl: "https://example/1.png",
        grade: "A",
        pickRate: 8,
        winRate: 51,
      },
    ],
  };
}

function detail(id: number): ChampionDetail {
  return {
    id,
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
    ],
    coreItems: [{ name: "강철심장", iconUrl: null }],
    startingItems: [],
    summoners: [],
    skillOrder: "QWE",
    trios: [],
  };
}

function cached(row: ChampionDetail): CachedChampionDetail {
  return { syncedAt: "2026-11-01T00:00:00.000Z", schema: CHAMPION_DETAIL_SCHEMA, detail: row };
}

function emptyRates(): CollectionRates {
  return { patch: "16.23", games: 0, champions: [], augments: [], championAugments: [] };
}
