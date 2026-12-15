import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mmrAliasSearchKey } from "../../domain/mmr-aliases";
import { HttpPublishedMmr } from "./published-mmr-http";

const penguin = { gameName: "펭귄", tagLine: "KR1" };

describe("HttpPublishedMmr", () => {
  it("reads the live season shard for a normalized Riot ID", async () => {
    const key = mmrAliasSearchKey(penguin.gameName, penguin.tagLine)!;
    const digest = createHash("sha256").update(key).digest("hex");
    const prefix = digest.slice(0, 2);
    const paths: string[] = [];
    const mmr = new HttpPublishedMmr("https://pengu-site.pages.dev", (async (input: string | URL) => {
      const url = String(input);
      paths.push(url);
      if (url.endsWith("/mmr-data/s3/index.json")) {
        return Response.json({
          version: 1, season: 3, shards: 256, generation: "g1", updatedAt: "now", players: 1,
          buckets: [Number.parseInt(prefix, 16)],
          apex: { challenger: 2173, grandmaster: 2110 },
        });
      }
      if (url.endsWith(`/mmr-data/s3/g1/${prefix}.json`)) {
        return Response.json({ [digest]: [1642, 40, 22, 29] });
      }
      return new Response("missing", { status: 404 });
    }) as typeof fetch);
    expect(await mmr.find(penguin)).toEqual({
      rating: { score: 1642, games: 40, wins: 22 },
      apex: { challenger: 2173, grandmaster: 2110 },
    });
    expect(await mmr.find(penguin)).toEqual({
      rating: { score: 1642, games: 40, wins: 22 },
      apex: { challenger: 2173, grandmaster: 2110 },
    });
    expect(paths.filter((row) => row.endsWith("/index.json"))).toHaveLength(1);
    expect(paths[0]).toBe("https://pengu-site.pages.dev/mmr-data/s3/index.json");
  });

  it("returns nothing when the name is not in a published bucket", async () => {
    const mmr = new HttpPublishedMmr("https://pengu-site.pages.dev", (async (input: string | URL) => {
      if (String(input).endsWith("/index.json")) {
        return Response.json({
          version: 1, season: 3, shards: 256, generation: "g1", updatedAt: "now", players: 1, buckets: [],
        });
      }
      throw new Error(`unexpected ${String(input)}`);
    }) as typeof fetch);
    expect(await mmr.find(penguin)).toBeNull();
  });
});
