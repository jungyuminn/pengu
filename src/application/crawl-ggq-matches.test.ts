import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { crawlGqMatches } from "./crawl-ggq-matches";
import { accountRef } from "../infrastructure/collection/lcu-sample";
import { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function gqMatch(id: number, accounts: string[]) {
  return {
    gameId: id, gameVersion: "16.23.1", platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: 1 + i, win: i < 5,
      puuid: accounts[i] ?? `x${i}`, riotIdGameName: `N${i}`, riotIdTagline: "KR1",
      items: [3006, 3078, 0, 0, 0, 0, 3340],
      playerAugments: [12, 0, 13, 0, 0, 0],
      summonerSpells: [4, 32],
    })),
  };
}

describe.skipIf(!sqlite)("GGQ crawl", () => {
  it("saves unique Mayhem matches from a listed page", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-crawl-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.rememberPeers([[accountRef("seed"), "seed"]]);
      let pages = 0;
      await crawlGqMatches(store, () => pages >= 1, {
        concurrency: 1,
        fetchPage: async () => {
          pages += 1;
          return [gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])];
        },
      });
      expect(store.stats("16.23").games).toBe(1);
      expect(store.takeGqJob()?.puuid).toBe("a");
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
