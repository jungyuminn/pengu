import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { collectMatches, type CollectionSource, type HistoryPage } from "../../application/collect-matches";
import { ArchiveSource } from "./archive";
import { accountRef } from "./lcu-sample";
import { SqliteCollectionStore } from "./sqlite-store";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

function game(id: number, version = "16.22.1", accounts = ["a", "b"]) {
  return {
    gameId: id, gameVersion: version, platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participantIdentities: accounts.map((puuid, i) => ({ participantId: i + 1, player: { puuid } })),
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

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function archiveDir() {
  const dir = await mkdtemp(path.join(tmpdir(), "pengu-queue-"));
  dirs.push(dir);
  async function json(parts: string[], data: unknown) {
    const file = path.join(dir, ...parts);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data));
  }
  async function history(account: string, page: number, gameIds: number[], hasMore = false) {
    await json(["histories", accountRef(account), page + ".json"], { gameIds, hasMore });
  }
  return { dir, json, history };
}

function recording(inner: ArchiveSource): CollectionSource & { opened: string[] } {
  const opened: string[] = [];
  return {
    opened,
    history: async (account, page) => {
      opened.push(`${account}:${page}`);
      return inner.history(account, page);
    },
    detail: id => inner.detail(id),
  };
}

describe("collection queue", () => {
  it.skipIf(!sqlite)("skips older history pages when the current window is already saved", async () => {
    const { dir, json, history } = await archiveDir();
    await history("b", 0, [1]);
    await history("a", 0, [1], true);
    await history("a", 1, [99]);
    await json(["matches", "1.json"], game(1));
    await json(["matches", "99.json"], game(99, "16.22.1", ["a"]));
    const inner = new ArchiveSource(dir);
    const source = recording(inner);
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("b"));
      await collectMatches(source, store, run);
      expect(source.opened).toEqual([`${accountRef("b")}:0`, `${accountRef("a")}:0`]);
      expect(store.progress().run).toMatchObject({ added: 1, missing: 0, repeated_refs: 1, active: 0 });
      expect(store.stats("16.22").games).toBe(1);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("opens the newest teammate history before older queued pages", async () => {
    const { dir, json, history } = await archiveDir();
    await history("seed", 0, [1]);
    await history("old", 0, [1]);
    await history("new", 0, [1]);
    await json(["matches", "1.json"], game(1, "16.22.1", ["seed", "old", "new"]));
    const inner = new ArchiveSource(dir);
    const source = recording(inner);
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("seed"));
      await collectMatches(source, store, run);
      expect(source.opened).toEqual([
        `${accountRef("seed")}:0`,
        `${accountRef("new")}:0`,
        `${accountRef("old")}:0`,
      ]);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("skips older-patch details and keeps paging while live games are listed", async () => {
    const { dir, json } = await archiveDir();
    await json(["matches", "1.json"], game(1, "16.23.1", ["b", "a"]));
    await json(["matches", "2.json"], game(2, "16.22.1", ["a"]));
    await json(["matches", "99.json"], game(99, "16.23.1", ["a"]));
    const inner = new ArchiveSource(dir);
    const pages: Record<string, HistoryPage> = {
      [`${accountRef("b")}:0`]: { gameIds: [1], nextPage: null, patches: { 1: "16.23" } },
      [`${accountRef("a")}:0`]: {
        gameIds: [1, 2], nextPage: 20, patches: { 1: "16.23", 2: "16.22" },
      },
      [`${accountRef("a")}:20`]: { gameIds: [99], nextPage: null, patches: { 99: "16.23" } },
    };
    const opened: string[] = [];
    const details: number[] = [];
    const source: CollectionSource = {
      history: async (account, page) => {
        opened.push(`${account}:${page}`);
        return pages[`${account}:${page}`] ?? null;
      },
      detail: async (id) => {
        details.push(id);
        return inner.detail(id);
      },
    };
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("b"));
      await collectMatches(source, store, run);
      expect(opened).toEqual([`${accountRef("b")}:0`, `${accountRef("a")}:0`, `${accountRef("a")}:20`]);
      expect(details).toEqual([1, 99]);
      expect(store.stats("16.23").games).toBe(2);
      expect(store.stats("16.22").games).toBe(0);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("keeps paging while the window has a new live game", async () => {
    const { dir, json } = await archiveDir();
    await json(["matches", "1.json"], game(1, "16.23.1", ["b", "a"]));
    await json(["matches", "50.json"], game(50, "16.23.1", ["a"]));
    await json(["matches", "99.json"], game(99, "16.23.1", ["a"]));
    const inner = new ArchiveSource(dir);
    const pages: Record<string, HistoryPage> = {
      [`${accountRef("b")}:0`]: { gameIds: [1], nextPage: null, patches: { 1: "16.23" } },
      [`${accountRef("a")}:0`]: {
        gameIds: [1, 50], nextPage: 20, patches: { 1: "16.23", 50: "16.23" },
      },
      [`${accountRef("a")}:20`]: { gameIds: [99], nextPage: null, patches: { 99: "16.23" } },
    };
    const opened: string[] = [];
    const details: number[] = [];
    const source: CollectionSource = {
      history: async (account, page) => {
        opened.push(`${account}:${page}`);
        return pages[`${account}:${page}`] ?? null;
      },
      detail: async (id) => {
        details.push(id);
        return inner.detail(id);
      },
    };
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("b"));
      await collectMatches(source, store, run);
      expect(opened).toEqual([`${accountRef("b")}:0`, `${accountRef("a")}:0`, `${accountRef("a")}:20`]);
      expect(details).toEqual([1, 50, 99]);
      expect(store.stats("16.23").games).toBe(3);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("stops paging when the window has no live-patch games", async () => {
    const { dir, json } = await archiveDir();
    await json(["matches", "1.json"], game(1, "16.23.1", ["b", "a"]));
    await json(["matches", "2.json"], game(2, "16.22.1", ["a"]));
    await json(["matches", "99.json"], game(99, "16.23.1", ["a"]));
    const inner = new ArchiveSource(dir);
    const pages: Record<string, HistoryPage> = {
      [`${accountRef("b")}:0`]: { gameIds: [1], nextPage: null, patches: { 1: "16.23" } },
      [`${accountRef("a")}:0`]: { gameIds: [2], nextPage: 20, patches: { 2: "16.22" } },
      [`${accountRef("a")}:20`]: { gameIds: [99], nextPage: null, patches: { 99: "16.23" } },
    };
    const opened: string[] = [];
    const source: CollectionSource = {
      history: async (account, page) => {
        opened.push(`${account}:${page}`);
        return pages[`${account}:${page}`] ?? null;
      },
      detail: id => inner.detail(id),
    };
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("b"));
      await collectMatches(source, store, run);
      expect(opened).toEqual([`${accountRef("b")}:0`, `${accountRef("a")}:0`]);
      expect(store.stats("16.23").games).toBe(1);
      expect(store.stats("16.22").games).toBe(0);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("moves the live floor to a newer listed patch even when the old patch has more games", async () => {
    const { dir, json } = await archiveDir();
    await json(["matches", "1.json"], game(1, "16.23.1", ["b", "a"]));
    await json(["matches", "23.json"], game(23, "16.23.1", ["a"]));
    await json(["matches", "24.json"], game(24, "16.24.1", ["a"]));
    const inner = new ArchiveSource(dir);
    const details: number[] = [];
    const source: CollectionSource = {
      history: async (account, page) => {
        if (account === accountRef("b") && page === 0) {
          return { gameIds: [1], nextPage: null, patches: { 1: "16.23" } };
        }
        if (account === accountRef("a") && page === 0) {
          return { gameIds: [24, 23], nextPage: null, patches: { 24: "16.24", 23: "16.23" } };
        }
        return null;
      },
      detail: async (id) => {
        details.push(id);
        return inner.detail(id);
      },
    };
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("b"));
      await collectMatches(source, store, run);
      expect(details).toEqual([1, 24]);
      expect(store.latestPatch()).toBe("16.24");
      expect(store.stats("16.24").games).toBe(1);
      expect(store.stats("16.23").games).toBe(1);
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("puts a new account history in front of the existing queue", async () => {
    const { dir } = await archiveDir();
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("seed"));
      expect(store.queueAccountHistory("other")).toBe("queued");
      expect(store.queueAccountHistory("other")).toBe("moved");
      expect(store.lookupPuuid(accountRef("other"))).toBe("other");
      expect(store.next(run)).toMatchObject({ kind: "history", ref: accountRef("other"), page: 0 });
    } finally {
      store.close();
    }
  });

  it.skipIf(!sqlite)("does not steal a history page that is already in flight", async () => {
    const { dir } = await archiveDir();
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    try {
      const run = store.start("archive", dir, accountRef("seed"));
      expect(store.next(run)).toMatchObject({ kind: "history", ref: accountRef("seed"), page: 0 });
      expect(store.queueAccountHistory("seed")).toBe("in-flight");
    } finally {
      store.close();
    }
  });
});
