import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { crawlGqMatches } from "./crawl-ggq-matches";
import { timingsSnapshot } from "../infrastructure/collection/collect-timings";
import { accountRef } from "../infrastructure/collection/lcu-sample";
import { ensureGqQueue } from "../infrastructure/collection/sqlite-ggq";
import { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function gqMatch(id: number, accounts: string[], version: string) {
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

function roster(offset: number): string[] {
  return Array.from({ length: 10 }, (_, i) => `p${(offset + i) % 40}`);
}

async function runDensity(freshPerPage: number, pagesWanted: number, waitMs: number) {
  const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-density-"));
  const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
  let nextId = 1;
  try {
    store.start("chain", "", accountRef("seed"));
    store.ingestGqPage([gqMatch(nextId++, roster(0), "16.24.1")]);
    store.seedGqHot(Array.from({ length: 24 }, (_, i) => `p${i}`));
    let pages = 0;
    const started = Date.now();
    await crawlGqMatches(store, () => pages >= pagesWanted, {
      concurrency: 8,
      fetchPage: async () => {
        pages += 1;
        if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
        return Array.from({ length: 100 }, (_, i) => gqMatch(
          nextId++,
          roster(pages * 3 + i),
          i < freshPerPage ? "16.24.1" : "16.23.1",
        ));
      },
    });
    const seconds = (Date.now() - started) / 1000;
    const games = store.stats("16.24").games - 1;
    return {
      pages,
      games,
      seconds,
      uniquePerPage: pages ? games / pages : 0,
      uniquePerS: seconds ? games / seconds : 0,
    };
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
}

describe.skipIf(!sqlite)("GGQ dawn-like page density", () => {
  it("saves about six current-patch games per dawn-like page", async () => {
    const result = await runDensity(6, 16, 0);
    expect(result.uniquePerPage).toBeGreaterThan(5.5);
    expect(result.uniquePerPage).toBeLessThan(6.5);
  });

  it("saves about one current-patch game per sparse page", async () => {
    const result = await runDensity(1, 16, 0);
    expect(result.uniquePerPage).toBeGreaterThan(0.7);
    expect(result.uniquePerPage).toBeLessThan(1.3);
  });

  it("reaches dawn-like unique/s when pages are dense and fetches take ~1s", async () => {
    const dense = await runDensity(6, 16, 1000);
    const sparse = await runDensity(1, 16, 1000);
    expect(dense.uniquePerS).toBeGreaterThan(20);
    expect(dense.uniquePerS).toBeGreaterThan(sparse.uniquePerS * 3);
  }, 30_000);

  it.skipIf(!process.env.PENGU_GQ_HUGE)("keeps dawn-like unique/s with a million-row queue", async () => {
    const result = await runHugeDensity(6, 16, 1000);
    expect(result.uniquePerPage).toBeGreaterThan(5.5);
    expect(result.uniquePerS).toBeGreaterThan(20);
  }, 180_000);
});

async function runHugeDensity(freshPerPage: number, pagesWanted: number, waitMs: number) {
  const dir = await mkdtemp(path.join(tmpdir(), "pengu-gq-huge-"));
  const file = path.join(dir, "data.sqlite");
  const boot = new SqliteCollectionStore(file);
  let nextId = 1;
  try {
    boot.start("chain", "", accountRef("seed"));
    boot.ingestGqPage([gqMatch(nextId++, roster(0), "16.24.1")]);
  } finally {
    boot.close();
  }
  const bulk = new sqlite!.DatabaseSync(file);
  const filled = Date.now();
  try {
    bulk.exec("PRAGMA busy_timeout=180000; PRAGMA journal_mode=WAL; PRAGMA synchronous=OFF");
    ensureGqQueue(bulk);
    bulk.exec("BEGIN");
    const insert = bulk.prepare("INSERT OR IGNORE INTO ggq_queue(puuid,page,done,hot,seq) VALUES(?,?,?,?,0)");
    for (let i = 0; i < 1_000_000; i += 1) insert.run(`done-${i}`, 1, 1, 0);
    for (let i = 0; i < 270_000; i += 1) insert.run(`cold-${i}`, 1, 0, 0);
    bulk.exec("COMMIT");
  } finally {
    bulk.close();
  }
  const insertMs = Date.now() - filled;
  const store = new SqliteCollectionStore(file, { migrate: false, releaseClaims: false });
  try {
    store.seedGqHot(Array.from({ length: 24 }, (_, i) => `p${i}`));
    let pages = 0;
    const started = Date.now();
    await crawlGqMatches(store, () => pages >= pagesWanted, {
      concurrency: 8,
      fetchPage: async () => {
        pages += 1;
        if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
        return Array.from({ length: 100 }, (_, i) => gqMatch(
          nextId++,
          roster(pages * 3 + i),
          i < freshPerPage ? "16.24.1" : "16.23.1",
        ));
      },
    });
    const seconds = (Date.now() - started) / 1000;
    const games = store.stats("16.24").games - 1;
    const take = timingsSnapshot().durations["ggq-take"];
    return {
      insertMs,
      pages,
      games,
      seconds,
      uniquePerPage: pages ? games / pages : 0,
      uniquePerS: seconds ? games / seconds : 0,
      takeAvg: take?.avg ?? 0,
      takeMax: take?.max ?? 0,
    };
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
}
