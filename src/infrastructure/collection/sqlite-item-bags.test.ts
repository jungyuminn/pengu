import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { accountRef, lcuSample } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const dirs: string[] = [];

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("readChampionBuildRates", () => {
  it.skipIf(!sqlite)("includes short games and unknowns in the right denominators across retries and late imports", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-outcomes-"));
    dirs.push(dir);
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const sample = lcuSample(game(100, 59, [6610,3053])).sample;
      for (const [i,p] of sample.players.entries()) {
        if (i >= 5) p.items.fill(null);
      }
      store.addMatch(sample, "16.22");
      const first = store.rates("16.22").championBuilds;
      expect(first).toHaveLength(1);
      expect(first![0]).toMatchObject({label:"브루저", holders:5, eligible:10, pickRate:50, winRate:100, items:[]});
      store.addMatch(lcuSample(game(10,59,[6610,3053,6333,3161,6692])).sample, "16.22");
      const next = store.rates("16.22").championBuilds!;
      expect(next[0]).toMatchObject({holders:15,eligible:20,pickRate:75});
      expect(next[0]!.winRate).toBeCloseTo(100*10/15);
      expect(next[0]!.items).toHaveLength(5);
      expect(store.rates("16.22").championBuilds).toEqual(next);
    } finally { store.close(); }
  });
  it.skipIf(!sqlite)("clusters AP and AD bags for the same champion at rate time", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-item-bags-"));
    dirs.push(dir);
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("chain", "", accountRef("a"));
      store.complete(store.next(run)!, { type: "page", page: { gameIds: [1, 2, 3, 4], nextPage: null } });
      for (const id of [1, 2]) {
        store.complete(store.next(run)!, {
          type: "match",
          sample: lcuSample(game(id, 55, [3115, 3100, 3089, 4645, 3157])).sample,
          patch: "16.22",
          accounts: [],
        });
      }
      for (const id of [3, 4]) {
        store.complete(store.next(run)!, {
          type: "match",
          sample: lcuSample(game(id, 55, [6672, 3031, 3036, 3153, 3124])).sample,
          patch: "16.22",
          accounts: [],
        });
      }
      const builds = store.rates("16.22").championBuilds?.filter((row) => row.champion === 55) ?? [];
      expect(builds).toHaveLength(2);
      expect(builds.some((row) => row.items.includes(3115))).toBe(true);
      expect(builds.some((row) => row.items.includes(6672))).toBe(true);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("reads saved build rates without scanning unmarked games", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-outcomes-ro-"));
    dirs.push(dir);
    const file = path.join(dir, "data.sqlite");
    const store = new SqliteCollectionStore(file);
    let written;
    try {
      store.addMatch(lcuSample(game(100, 59, [6610, 3053])).sample, "16.22");
      written = store.rates("16.22").championBuilds;
    } finally {
      store.close();
    }
    const read = new SqliteCollectionStore(file, { migrate: false, releaseClaims: false, readOnly: true });
    try {
      expect(read.rates("16.22").championBuilds).toEqual(written);
    } finally {
      read.close();
    }
  });

  it.skipIf(!sqlite)("counts a bag when the match is saved so publish does not rescan it", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-item-bags-"));
    dirs.push(dir);
    const file = path.join(dir, "data.sqlite");
    const store = new SqliteCollectionStore(file);
    try {
      const run = store.start("chain", "", accountRef("a"));
      store.complete(store.next(run)!, { type: "page", page: { gameIds: [1], nextPage: null } });
      store.complete(store.next(run)!, {
        type: "match",
        sample: lcuSample(game(1, 55, [3115, 3100, 3089, 4645, 3157])).sample,
        patch: "16.22",
        accounts: [],
      });
    } finally {
      store.close();
    }
    const raw = new sqlite!.DatabaseSync(file);
    try {
      expect(raw.prepare("SELECT holders FROM rate_champion_bags WHERE champion=55").get()).toMatchObject({ holders: 10 });
      expect(raw.prepare("SELECT COUNT(*) AS n FROM rate_bag_done").get()).toMatchObject({ n: 1 });
    } finally {
      raw.close();
    }
  });
});

function game(id: number, champion: number, items: number[]) {
  return {
    gameId: id,
    gameVersion: "16.22.1",
    platformId: "KR",
    queueId: 2400,
    gameMode: "KIWI",
    participantIdentities: [{ participantId: 1, player: { puuid: "a" } }],
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1,
      teamId: i < 5 ? 100 : 200,
      championId: champion,
      spell1Id: 4,
      spell2Id: 32,
      stats: {
        win: i < 5,
        playerAugment1: 13,
        item0: items[0] ?? 0,
        item1: items[1] ?? 0,
        item2: items[2] ?? 0,
        item3: items[3] ?? 0,
        item4: items[4] ?? 0,
      },
    })),
  };
}
