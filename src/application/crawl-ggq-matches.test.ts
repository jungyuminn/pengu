import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { crawlGqMatches, gqDeepSlots } from "./crawl-ggq-matches";
import { ingestMatchSample } from "./ingest-match-sample";
import { GqHttpError, GGQ_PAGE_SIZE } from "../infrastructure/collection/ggq-client";
import { accountRef, lcuSample } from "../infrastructure/collection/lcu-sample";
import { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function drainGq(store: SqliteCollectionStore) {
  for (;;) {
    const job = store.takeGqJob();
    if (!job) break;
    store.completeGqJob(job.puuid, null);
  }
}

function gqMatch(id: number, accounts: string[], version = "16.23.1") {
  return {
    gameId: id, gameVersion: version, platformId: "KR", queueId: 2400, gameMode: "KIWI",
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
  it("keeps two of eight workers on extra pages", () => {
    expect(gqDeepSlots(8)).toBe(2);
    expect(gqDeepSlots(4)).toBe(1);
    expect(gqDeepSlots(1)).toBe(1);
  });

  it("saves unique Mayhem matches from a listed page", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-crawl-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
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

  it("does not save older patches once the current patch exists", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-patch-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
      store.ingestGqPage([gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])]);
      store.ingestGqPage([gqMatch(51, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"], "16.22.1")]);
      expect(store.stats("16.23").games).toBe(1);
      expect(store.stats("16.22").games).toBe(0);
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("reopens players from a newly saved match and leaves other finished accounts", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-no-rewind-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["outsider"]);
      expect(store.takeGqJob()).toEqual({ puuid: "outsider", page: 1 });
      store.completeGqJob("outsider", null);
      store.seedGqHot(["seed"]);
      store.ingestGqPage([gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])]);
      drainGq(store);
      expect(store.takeGqJob()).toBeNull();
      store.ingestGqPage([gqMatch(60, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"], "16.24.1")]);
      const opened: string[] = [];
      for (;;) {
        const job = store.takeGqJob();
        if (!job) break;
        opened.push(job.puuid);
        store.completeGqJob(job.puuid, null);
      }
      expect(opened).toContain("seed");
      expect(opened).not.toContain("outsider");
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("keeps paging a linked account through older patches", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-link-pages-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      const older = lcuSample({
        platformId: "KR", queueId: 2400, gameMode: "KIWI", gameId: 10, gameVersion: "16.22.1",
        participants: Array.from({ length: 10 }, (_, i) => ({
          participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: i + 1,
          stats: { win: i < 5, playerAugment1: 0 },
        })),
        participantIdentities: Array.from({ length: 10 }, (_, i) => ({
          participantId: i + 1,
          player: { puuid: `lcu-${i}`, gameName: `N${i}`, tagLine: "KR1" },
        })),
      }).sample;
      expect(ingestMatchSample(store, older)).toBe("added");
      expect(ingestMatchSample(store, {
        ...older,
        players: older.players.map((player, i) => ({ ...player, account: accountRef(`ggq-${i}`) })),
      })).toBe("duplicate");
      store.ingestGqPage([gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])]);
      drainGq(store);
      store.seedGq(["ggq-0"]);
      expect(store.seedLinkedGqHistory()).toBe(1);
      let pages = 0;
      await crawlGqMatches(store, () => pages >= 3 && !store.hasGqPending(), {
        concurrency: 1,
        fetchPage: async () => {
          pages += 1;
          return Array.from({ length: GGQ_PAGE_SIZE }, (_, i) => (
            gqMatch(40 - i, ["ggq-0", "b", "c", "d", "e", "f", "g", "h", "i", "j"], "16.22.1")
          ));
        },
      });
      expect(pages).toBe(3);
      expect(store.takeGqDeepJob()).toBeNull();
      expect(store.stats("16.22").games).toBe(1);
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("marks an all-old page done", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-old-done-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
      store.ingestGqPage([gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])]);
      drainGq(store);
      store.seedGqHot(["z"]);
      let pages = 0;
      await crawlGqMatches(store, () => pages >= 1 && !store.hasGqPending(), {
        concurrency: 1,
        fetchPage: async () => {
          pages += 1;
          return [gqMatch(40, ["z", "a", "b", "c", "d", "e", "f", "g", "h", "i"], "16.22.1")];
        },
      });
      expect(pages).toBe(1);
      expect(store.takeGqJob()).toBeNull();
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("marks a current-patch duplicate page done", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-dup-done-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
      store.ingestGqPage([gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])]);
      drainGq(store);
      store.seedGqHot(["z"]);
      let pages = 0;
      await crawlGqMatches(store, () => pages >= 1 && !store.hasGqPending(), {
        concurrency: 1,
        fetchPage: async () => {
          pages += 1;
          return [gqMatch(50, ["z", "a", "b", "c", "d", "e", "f", "g", "h", "i"])];
        },
      });
      expect(pages).toBe(1);
      expect(store.takeGqJob()).toBeNull();
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("stops paging an account whose current-patch page added nothing", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-empty-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
      store.ingestGqPage([gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])]);
      for (;;) {
        const job = store.takeGqJob();
        if (!job) break;
        store.completeGqJob(job.puuid, null);
      }
      store.seedGqHot(["z"]);
      let pages = 0;
      const dups = Array.from({ length: 100 }, () => gqMatch(50, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"]));
      await crawlGqMatches(store, () => pages >= 1 && !store.hasGqPending(), {
        concurrency: 1,
        fetchPage: async () => {
          pages += 1;
          return dups;
        },
      });
      expect(pages).toBe(1);
      expect(store.takeGqJob()).toBeNull();
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("starts another fetch before the previous page is saved", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-overlap-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
      store.seedGqHot(["p1", "p2", "p3"]);
      let inflight = 0;
      let peak = 0;
      let pages = 0;
      await crawlGqMatches(store, () => pages >= 3, {
        concurrency: 3,
        fetchPage: async () => {
          inflight += 1;
          peak = Math.max(peak, inflight);
          await new Promise(resolve => setTimeout(resolve, 40));
          inflight -= 1;
          pages += 1;
          return [gqMatch(200 + pages, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])];
        },
      });
      expect(peak).toBeGreaterThan(1);
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("stops on GGQ 403 and retries 429", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-stop-"));
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      store.start("chain", "", accountRef("seed"));
      store.seedGqHot(["seed"]);
      await expect(crawlGqMatches(store, () => false, {
        concurrency: 1,
        fetchPage: async () => { throw new GqHttpError(403); },
      })).rejects.toMatchObject({ status: 403 });
      let hits = 0;
      await crawlGqMatches(store, () => hits >= 2, {
        concurrency: 1,
        fetchPage: async () => {
          hits += 1;
          if (hits === 1) throw new GqHttpError(429, 1);
          return [gqMatch(51, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])];
        },
      });
      expect(store.stats("16.23").games).toBe(1);
      let net = 0;
      await crawlGqMatches(store, () => net >= 2, {
        concurrency: 1,
        fetchPage: async () => {
          net += 1;
          if (net === 1) throw Object.assign(new TypeError("fetch failed"), { name: "TypeError" });
          return [gqMatch(52, ["seed", "a", "b", "c", "d", "e", "f", "g", "h", "i"])];
        },
      });
      expect(store.stats("16.23").games).toBe(2);
    } finally {
      store.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

});
