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
          sample: lcuSample(game(id, 55, [3115, 3100, 3089])).sample,
          patch: "16.22",
          accounts: [],
        });
      }
      for (const id of [3, 4]) {
        store.complete(store.next(run)!, {
          type: "match",
          sample: lcuSample(game(id, 55, [6672, 3031, 3036])).sample,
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
        sample: lcuSample(game(1, 55, [3115, 3100, 3089])).sample,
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
      },
    })),
  };
}
