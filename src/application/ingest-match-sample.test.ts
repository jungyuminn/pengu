import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { ingestMatchSample } from "./ingest-match-sample";
import { parseMatchSample } from "./parse-match-sample";
import { lcuSample } from "../infrastructure/collection/lcu-sample";
import { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

function game(id: number) {
  return {
    gameId: id, gameVersion: "16.22.1", platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participantIdentities: ["a", "b"].map((puuid, i) => ({ participantId: i + 1, player: { puuid } })),
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: 1 + i,
      spell1Id: 4, spell2Id: 32,
      stats: {
        win: i < 5, playerAugment1: 12, playerAugment2: 0, playerAugment3: 13,
        item0: 3006, item1: 3078, item6: 3340,
      },
    })),
  };
}

describe("ingestMatchSample", () => {
  it("round-trips an LCU sample", () => {
    const sample = lcuSample(game(7)).sample;
    expect(parseMatchSample(JSON.parse(JSON.stringify(sample))).gameId).toBe(7);
  });

  it.skipIf(!sqlite)("skips a match that is already stored", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-ingest-"));
    dirs.push(dir);
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const sample = lcuSample(game(9)).sample;
      expect(ingestMatchSample(store, sample)).toBe("added");
      expect(ingestMatchSample(store, sample)).toBe("duplicate");
    } finally {
      store.close();
    }
  });
});
