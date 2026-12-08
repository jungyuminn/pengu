import { mkdtemp, rm, writeFile, mkdir } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { lcuSample } from "./lcu-sample";
import { serveCollectionHub } from "./hub-server";
import { SqliteCollectionStore } from "./sqlite-store";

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

describe("collection hub", () => {
  it.skipIf(!sqlite)("accepts a match with the hub token", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-hub-"));
    dirs.push(dir);
    const published = path.join(dir, "pengu");
    await mkdir(published, { recursive: true });
    await mkdir(path.join(published, "p", "16.21"), { recursive: true });
    await writeFile(path.join(published, "stats.json"), JSON.stringify({ patch: "16.22", champions: [] }), "utf8");
    await writeFile(path.join(published, "champions.json"), JSON.stringify({ 1: { detail: { id: 1 } } }), "utf8");
    await writeFile(path.join(published, "patches.json"), JSON.stringify({ current: "16.22" }), "utf8");
    await writeFile(path.join(published, "p", "16.21", "stats.json"), JSON.stringify({ patch: "16.21" }), "utf8");
    const store = new SqliteCollectionStore(path.join(dir, "data.sqlite"));
    const abort = new AbortController();
    try {
      const bound = await serveCollectionHub({
        store,
        config: { token: "secret", listen: "127.0.0.1:0" },
        publishedDir: published,
        signal: abort.signal,
      });
      const sample = lcuSample(game(11)).sample;
      const added = await fetch(`http://127.0.0.1:${bound.port}/matches`, {
        method: "POST",
        headers: { Authorization: "Bearer secret", "Content-Type": "application/json" },
        body: JSON.stringify(sample),
      });
      expect(await added.json()).toEqual({ status: "added" });
      const denied = await fetch(`http://127.0.0.1:${bound.port}/matches`, {
        method: "POST",
        headers: { Authorization: "Bearer other", "Content-Type": "application/json" },
        body: JSON.stringify(sample),
      });
      expect(denied.status).toBe(401);
      const stats = await fetch(`http://127.0.0.1:${bound.port}/stats.json`);
      expect(await stats.json()).toMatchObject({ patch: "16.22" });
      const champions = await fetch(`http://127.0.0.1:${bound.port}/champions.json`);
      expect(await champions.json()).toMatchObject({ 1: { detail: { id: 1 } } });
      const patches = await fetch(`http://127.0.0.1:${bound.port}/patches.json`);
      expect(await patches.json()).toMatchObject({ current: "16.22" });
      const archived = await fetch(`http://127.0.0.1:${bound.port}/p/16.21/stats.json`);
      expect(await archived.json()).toMatchObject({ patch: "16.21" });
      const deniedPost = await fetch(`http://127.0.0.1:${bound.port}/matches`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample),
      });
      expect(deniedPost.status).toBe(401);
    } finally {
      abort.abort();
      store.close();
    }
  });
});
