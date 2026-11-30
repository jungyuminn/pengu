import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { accountRef, lcuSample } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function game(id: number, version = "16.22.1") {
  return {
    gameId: id, gameVersion: version, platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participantIdentities: ["a", "b"].map((puuid, i) => ({ participantId: i + 1, player: { puuid } })),
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: 1 + i,
      spell1Id: 4, spell2Id: 32,
      stats: { win: i < 5, playerAugment1: 12, playerAugment2: 0, playerAugment3: 13, item0: 3006, item1: 3078, item6: 3340 },
    })),
  };
}

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("importNewMatches", () => {
  it.skipIf(!sqlite)("copies only games the destination does not already have", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-merge-"));
    dirs.push(dir);
    const destFile = path.join(dir, "dest.sqlite");
    const srcFile = path.join(dir, "src.sqlite");
    const dest = new SqliteCollectionStore(destFile);
    const src = new SqliteCollectionStore(srcFile);
    try {
      const destRun = dest.start("chain", "", accountRef("a"));
      dest.complete(dest.next(destRun)!, { type: "page", page: { gameIds: [1], nextPage: null } });
      dest.complete(dest.next(destRun)!, {
        type: "match", sample: lcuSample(game(1)).sample, patch: "16.22", accounts: [],
      });
      const srcRun = src.start("chain", "", accountRef("b"));
      src.complete(src.next(srcRun)!, { type: "page", page: { gameIds: [1, 2], nextPage: null } });
      src.complete(src.next(srcRun)!, {
        type: "match", sample: lcuSample(game(1)).sample, patch: "16.22", accounts: [],
      });
      src.complete(src.next(srcRun)!, {
        type: "match", sample: lcuSample(game(2)).sample, patch: "16.22", accounts: [],
      });
    } finally {
      dest.close();
      src.close();
    }
    const opened = new SqliteCollectionStore(destFile);
    try {
      expect(opened.importNewMatches(srcFile)).toEqual({ added: 1, skipped: 1 });
      expect(opened.patches()).toEqual([{ patch: "16.22", games: 2 }]);
      expect(opened.rates("16.22").games).toBe(2);
    } finally {
      opened.close();
    }
  });
});
