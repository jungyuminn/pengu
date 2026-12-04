import { describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { ChampionDetail } from "../domain/champion-detail";
import type { CollectionRates } from "../domain/collection-rates";
import { CHAMPION_DETAIL_SCHEMA } from "./champion-detail-freshness";
import { PublishLocalStats } from "./publish-local-stats";
import type { CachedChampionDetail } from "./ports";

describe("PublishLocalStats", () => {
  it("overlays collection rates onto cached identity", async () => {
    const identity = snapshot();
    const details = new Map<number, CachedChampionDetail>([[1, cached(detail(1))]]);
    let written: StatsSnapshot | null = identity;
    const rates: CollectionRates = {
      patch: "16.23",
      games: 100,
      champions: [{ champion: 1, appearances: 50, wins: 30 }],
      augments: [{ augment: 11, holders: 80, wins: 48, matches: 80 }],
      championAugments: [{ champion: 1, augment: 11, holders: 20, wins: 14, matches: 20 }],
      championSpells: [{ champion: 1, spellA: 4, spellB: 32, holders: 20 }],
      championItems: [{ champion: 1, item: 3084, holders: 20 }],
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
      null,
      new Map([[1, "Q > W > E"]]),
    ).execute();

    expect(result.source).toBe("local");
    expect(result.games).toBe(100);
    expect(result.champions[0]?.winRate).toBe(60);
    expect(result.champions[0]?.names.ko).toBe("뽀삐");
    expect(details.get(1)?.detail.winRate).toBe(60);
    expect(details.get(1)?.detail.coreItems.map((row) => row.id)).toEqual([3084]);
    expect(details.get(1)?.detail.augments[0]?.winRate).toBe(70);
    expect(details.get(1)?.detail.summoners.map((row) => row.id)).toEqual([32, 4]);
    expect(details.get(1)?.detail.skillOrder).toBe("Q > W > E");
    expect(details.get(1)?.detail.startingItems).toEqual([]);
    expect(details.get(1)?.detail.trios).toEqual([]);
  });

  it("writes clustered item paths onto champion details", async () => {
    const details = new Map<number, CachedChampionDetail>([[1, cached(detail(1))]]);
    const rates: CollectionRates = {
      patch: "16.23",
      games: 100,
      champions: [{ champion: 1, appearances: 50, wins: 30 }],
      augments: [{ augment: 11, holders: 80, wins: 48, matches: 80 }],
      championAugments: [{ champion: 1, augment: 11, holders: 20, wins: 14, matches: 20 }],
      championItems: [{ champion: 1, item: 3084, holders: 20 }],
      championBuilds: [
        { champion: 1, signature: 3115, items: [3115, 3100, 3089], holders: 80 },
        { champion: 1, signature: 6672, items: [6672, 3031, 3036], holders: 40 },
      ],
    };
    await new PublishLocalStats(
      { latestPatch: () => "16.23", rates: () => rates },
      { read: async () => snapshot(), write: async () => undefined },
      {
        list: async () => [...details.keys()],
        read: async (id) => details.get(id) ?? null,
        write: async (id, next) => {
          details.set(id, { syncedAt: "now", schema: CHAMPION_DETAIL_SCHEMA, detail: next });
        },
      },
    ).execute();
    expect(details.get(1)?.detail.coreItems.map((row) => row.id)).toEqual([3115, 3100, 3089]);
    expect(details.get(1)?.detail.itemBuilds?.map((row) => row.id)).toEqual([3115, 6672]);
  });

  it("builds identity from the game catalog when the cache is empty", async () => {
    const details = new Map<number, CachedChampionDetail>();
    let written: StatsSnapshot | null = null;
    const rates: CollectionRates = {
      patch: "16.23",
      games: 100,
      champions: [{ champion: 1, appearances: 50, wins: 30 }],
      augments: [{ augment: 11, holders: 80, wins: 48, matches: 80 }],
      championAugments: [{ champion: 1, augment: 11, holders: 20, wins: 14, matches: 20 }],
      championSpells: [{ champion: 1, spellA: 4, spellB: 32, holders: 20 }],
      championItems: [{ champion: 1, item: 3084, holders: 20 }],
    };
    const result = await new PublishLocalStats(
      { latestPatch: () => "16.23", rates: () => rates },
      {
        read: async () => null,
        write: async (next) => {
          written = next;
        },
      },
      {
        list: async () => [],
        read: async (id) => details.get(id) ?? null,
        write: async (id, next) => {
          details.set(id, { syncedAt: "now", schema: CHAMPION_DETAIL_SCHEMA, detail: next });
        },
      },
      {
        champions: async () => snapshot().champions,
        augments: async () => snapshot().augments,
      },
      new Map([[1, "Q > W > E"]]),
    ).execute();
    expect(result.champions[0]?.names.ko).toBe("뽀삐");
    expect(written?.source).toBe("local");
    expect(details.get(1)?.detail.augments[0]?.name).toBe("거인");
    expect(details.get(1)?.detail.coreItems.map((row) => row.id)).toEqual([3084]);
    expect(details.get(1)?.detail.summoners.map((row) => row.id)).toEqual([32, 4]);
    expect(details.get(1)?.detail.skillOrder).toBe("Q > W > E");
    expect(details.get(1)?.detail.startingItems).toEqual([]);
  });

  it("stubs names when neither catalog nor cache exists", async () => {
    const rates: CollectionRates = {
      patch: "16.23",
      games: 10,
      champions: [{ champion: 1, appearances: 10, wins: 6 }],
      augments: [{ augment: 11, holders: 10, wins: 6, matches: 10 }],
      championAugments: [],
    };
    const result = await new PublishLocalStats(
      { latestPatch: () => "16.23", rates: () => rates },
      { read: async () => null, write: async () => undefined },
      { list: async () => [], read: async () => null, write: async () => undefined },
    ).execute();
    expect(result.champions[0]?.names.ko).toBe("#1");
    expect(result.augments[0]?.names.ko).toBe("#11");
  });

  it("asks for collected games when the rate table is empty", async () => {
    const publish = new PublishLocalStats(
      { latestPatch: () => "16.23", rates: () => emptyRates() },
      { read: async () => null, write: async () => undefined },
      { list: async () => [], read: async () => null, write: async () => undefined },
    );
    await expect(publish.execute()).rejects.toThrow("16.23 패치 경기가 없습니다");
  });
});

function snapshot(): StatsSnapshot {
  return {
    patch: "16.23",
    source: "local",
    syncedAt: "2026-11-01T00:00:00.000Z",
    attribution: "로컬 수집",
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
    startingItems: [{ name: "원기 회복의 구슬", iconUrl: null }],
    summoners: [],
    skillOrder: "QWE",
    trios: [{ ids: [99], names: ["옛조합"], icons: [], winRate: 99 }],
  };
}

function cached(row: ChampionDetail): CachedChampionDetail {
  return { syncedAt: "2026-11-01T00:00:00.000Z", schema: CHAMPION_DETAIL_SCHEMA, detail: row };
}

function emptyRates(): CollectionRates {
  return { patch: "16.23", games: 0, champions: [], augments: [], championAugments: [] };
}
