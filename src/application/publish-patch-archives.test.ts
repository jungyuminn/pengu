import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import type { StatsSnapshot } from "../domain/augment";
import type { CollectionRates } from "../domain/collection-rates";
import { CHAMPION_DETAIL_SCHEMA } from "./champion-detail-freshness";
import { publishPatchArchives } from "./publish-patch-archives";
import type { CachedChampionDetail } from "./ports";

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("publishPatchArchives", () => {
  it("keeps the live latest files and writes older patches beside them", async () => {
    const penguDir = await mkdtemp(path.join(tmpdir(), "pengu-archive-"));
    dirs.push(penguDir);
    await writeFile(path.join(penguDir, "stats.json"), JSON.stringify(snapshot("16.23")), "utf8");
    await writeFile(path.join(penguDir, "champions.json"), "{\"1\":{\"detail\":{\"id\":1}}}", "utf8");
    const details = new Map<number, CachedChampionDetail>([[1, cached()]]);

    const index = await publishPatchArchives({
      penguDir,
      currentPatch: "16.23",
      snapshot: snapshot("16.23"),
      listings: [
        { patch: "16.23", games: 50 },
        { patch: "16.22", games: 20 },
      ],
      otherRates: [rates("16.22")],
      details: {
        list: async () => [...details.keys()],
        read: async (id) => details.get(id) ?? null,
        write: async () => undefined,
      },
      skillOrders: new Map([[1, "Q > W > E"]]),
    });

    expect(index.current).toBe("16.23");
    expect(index.patches.map((row) => row.patch)).toEqual(["16.23", "16.22"]);
    expect(JSON.parse(await readFile(path.join(penguDir, "patches.json"), "utf8")).current).toBe("16.23");
    expect(JSON.parse(await readFile(path.join(penguDir, "p", "16.23", "stats.json"), "utf8")).patch).toBe("16.23");
    expect(JSON.parse(await readFile(path.join(penguDir, "p", "16.22", "stats.json"), "utf8"))).toMatchObject({
      patch: "16.22",
      games: 20,
    });
    expect(JSON.parse(await readFile(path.join(penguDir, "p", "16.22", "champions.json"), "utf8"))["1"].detail).toMatchObject({
      id: 1,
      winRate: 75,
      skillOrder: "Q > W > E",
    });
    expect(JSON.parse(await readFile(path.join(penguDir, "stats.json"), "utf8")).patch).toBe("16.23");
  });
});

function snapshot(patch: string): StatsSnapshot {
  return {
    patch,
    source: "local",
    syncedAt: "2026-12-09T00:00:00.000Z",
    attribution: "로컬 수집",
    games: 50,
    augments: [{
      id: "11", numericId: 11, names: { ko: "거인", en: "Giant" }, rarity: "gold",
      grade: "S", pickRate: 40, winRate: 55, sample: 100,
    }],
    champions: [{
      id: 1, key: "Poppy", names: { ko: "뽀삐", en: "Poppy" }, title: "",
      iconUrl: null, grade: "A", pickRate: 8, winRate: 51,
    }],
  };
}

function rates(patch: string): CollectionRates {
  return {
    patch,
    games: 20,
    champions: [{ champion: 1, appearances: 20, wins: 15 }],
    augments: [{ augment: 11, holders: 16, wins: 10, matches: 16 }],
    championAugments: [{ champion: 1, augment: 11, holders: 8, wins: 6, matches: 8 }],
    championSpells: [{ champion: 1, spellA: 4, spellB: 32, holders: 8 }],
    championItems: [{ champion: 1, item: 3084, holders: 8 }],
  };
}

function cached(): CachedChampionDetail {
  return {
    syncedAt: "2026-12-09T00:00:00.000Z",
    schema: CHAMPION_DETAIL_SCHEMA,
    detail: {
      id: 1, name: "뽀삐", title: "", key: "Poppy", iconUrl: null, roles: [],
      grade: "A", pickRate: 8, winRate: 51, patch: "16.23",
      augments: [{ id: 11, name: "거인", grade: "S", rarity: "gold", pickRate: 40, winRate: 55, iconUrl: null }],
      coreItems: [], startingItems: [], summoners: [], skillOrder: "", trios: [],
    },
  };
}
