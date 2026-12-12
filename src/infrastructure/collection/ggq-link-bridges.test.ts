import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ingestMatchSample } from "../../application/ingest-match-sample";
import { GGQ_LINK_START_PAGE } from "./ggq-client";
import { accountRef, lcuSample } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const cleanup: Array<() => void> = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

const UNLINKED = "123e4567-e89b-12d3-a456-426614174000";
const LINKED_LCU = "223e4567-e89b-12d3-a456-426614174001";

function sample(gameId: number, puuids: string[]) {
  return lcuSample({
    platformId: "KR", queueId: 2400, gameMode: "KIWI", gameId, gameVersion: "16.23.1",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1,
      stats: { win: i < 5, playerAugment1: 0 },
    })),
    participantIdentities: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1,
      player: { puuid: puuids[i] ?? `fill-${gameId}-${i}`, gameName: `N${i}`, tagLine: "KR1" },
    })),
  }).sample;
}

describe.skipIf(!sqlite)("GGQ link bridges", () => {
  it("opens page 2 of linked GGQ ids that shared a stored game with an unlinked LCU uuid", () => {
    const dir = mkdtempSync(join(tmpdir(), "pengu-gq-bridge-"));
    cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
    const store = new SqliteCollectionStore(join(dir, "data.sqlite"));
    cleanup.push(() => store.close());
    store.start("chain", "", accountRef("seed"));
    const linked = sample(10, [LINKED_LCU, ...Array.from({ length: 9 }, (_, i) => `lcu-${i + 1}`)]);
    expect(ingestMatchSample(store, linked)).toBe("added");
    expect(ingestMatchSample(store, {
      ...linked,
      players: linked.players.map((player, i) => ({ ...player, account: accountRef(`ggq-${i}`) })),
    })).toBe("duplicate");
    expect(ingestMatchSample(store, sample(20, [UNLINKED, LINKED_LCU]))).toBe("added");
    store.rememberPeers([
      [accountRef(UNLINKED), UNLINKED],
      [accountRef(LINKED_LCU), LINKED_LCU],
      [accountRef("ggq-0"), "ggq-0"],
      [accountRef("ggq-1"), "ggq-1"],
    ]);
    store.seedGq(["ggq-0", "ggq-1"]);
    expect(store.seedGqLinkBridges()).toBe(1);
    expect(store.takeGqDeepJob()).toEqual({ puuid: "ggq-0", page: GGQ_LINK_START_PAGE });
    expect(store.takeGqDeepJob()).toBeNull();
    expect(store.takeGqJob()?.puuid).toBe("ggq-1");
  });
});
