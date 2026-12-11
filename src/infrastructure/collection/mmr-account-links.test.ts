import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ingestMatchSample } from "../../application/ingest-match-sample";
import { accountRef, lcuSample } from "./lcu-sample";
import { mmrAccountCanonicals } from "./mmr-account-links";
import { readMmrRatings } from "./sqlite-mmr";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;
const cleanup: Array<() => void> = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

function database() {
  const dir = mkdtempSync(join(tmpdir(), "pengu-account-links-"));
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "test.sqlite");
  const store = new SqliteCollectionStore(file);
  cleanup.push(() => store.close());
  const db = new sqlite!.DatabaseSync(file);
  cleanup.push(() => db.close());
  return { store, db };
}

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

describe.skipIf(!sqlite)("seat-matched MMR account links", () => {
  it("links a later payload's hash to the stored seat and replays both games as one player", () => {
    const { store, db } = database();
    expect(ingestMatchSample(store, sample(10, "lcu"))).toBe("added");
    expect(ingestMatchSample(store, sample(10, "ggq"))).toBe("duplicate");
    const later = sample(20, "lcu");
    later.players[0] = { ...later.players[0]!, account: accountRef("ggq-0") };
    expect(ingestMatchSample(store, later)).toBe("added");

    const lcu = accountRef("lcu-0"), ggq = accountRef("ggq-0");
    const root = lcu < ggq ? lcu : ggq;
    const other = root === lcu ? ggq : lcu;
    expect(mmrAccountCanonicals(db).get(other)).toBe(root);
    const ratings = readMmrRatings(db);
    expect(ratings.get(root)?.games).toBe(2);
    expect(ratings.get(other)).toBeUndefined();
  });

  it("links a stored older match from a later GGQ page without saving it again", () => {
    const { store, db } = database();
    const older = sample(10, "lcu");
    older.version = "16.22.1";
    expect(ingestMatchSample(store, older)).toBe("added");
    store.ingestGqPage([gqPage(20, "16.23.1", "live")]);
    store.ingestGqPage([gqPage(10, "16.22.1", "ggq")]);

    const lcu = accountRef("lcu-0"), ggq = accountRef("ggq-0");
    const root = lcu < ggq ? lcu : ggq;
    const other = root === lcu ? ggq : lcu;
    expect(mmrAccountCanonicals(db).get(other)).toBe(root);
    expect(store.stats("16.22").games).toBe(1);
    expect(store.stats("16.23").games).toBe(1);
    expect(readMmrRatings(db).get(root)?.games).toBe(1);
  });
});

function gqPage(gameId: number, version: string, prefix: string) {
  return {
    gameId, gameVersion: version, platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1, win: i < 5,
      puuid: `${prefix}-${i}`, riotIdGameName: `N${i}`, riotIdTagline: "KR1",
      items: [3006, 3078, 0, 0, 0, 0, 3340],
      playerAugments: [12, 0, 13, 0, 0, 0],
      summonerSpells: [4, 32],
    })),
  };
}
