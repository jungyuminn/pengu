import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ingestMatchSample } from "../../application/ingest-match-sample";
import { accountRef, lcuSample } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const cleanup: Array<() => void> = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

function sample(gameId: number, prefix: string) {
  return lcuSample({
    platformId: "KR", queueId: 2400, gameMode: "KIWI", gameId, gameVersion: "16.23.1",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1,
      stats: { win: i < 5, playerAugment1: 0 },
    })),
    participantIdentities: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1,
      player: { puuid: `${prefix}-${i}`, gameName: `N${i}`, tagLine: "KR1" },
    })),
  }).sample;
}

describe.skipIf(!sqlite)("linked GGQ history seed", () => {
  it("reopens linked GGQ ids and skips Riot UUIDs", () => {
    const dir = mkdtempSync(join(tmpdir(), "pengu-gq-link-"));
    cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
    const store = new SqliteCollectionStore(join(dir, "data.sqlite"));
    cleanup.push(() => store.close());
    store.start("chain", "", accountRef("seed"));
    expect(ingestMatchSample(store, sample(10, "lcu"))).toBe("added");
    expect(ingestMatchSample(store, sample(10, "ggq"))).toBe("duplicate");
    const uuid = "123e4567-e89b-12d3-a456-426614174000";
    store.seedGq(["ggq-0", uuid, "unrelated"]);
    expect(store.seedLinkedGqHistory()).toBe(1);
    expect([store.takeGqJob()?.puuid, store.takeGqJob()?.puuid].sort()).toEqual(["unrelated", uuid].sort());
    expect(store.takeGqJob()).toBeNull();
    expect(store.takeGqDeepJob()).toEqual({ puuid: "ggq-0", page: 1 });
    expect(store.takeGqDeepJob()).toBeNull();
  });
});
