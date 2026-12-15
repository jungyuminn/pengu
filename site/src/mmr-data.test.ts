import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMmrIndex, findMmr, requestMmrLookup, type MmrIndex } from "./mmr-data";

const index: MmrIndex = {
  version: 1, season: 3, shards: 256, players: 2, generation: "20261206", updatedAt: "2026-12-06T00:00:00Z",
};
const id = "펭구15#kr1";
const hash = "0b00bafac5863bf2c4b957d695d55dd57e4ee4b62c8d9a17479baedbddd79da7";
const sameBucket = `0b${"0".repeat(62)}`;

function request(body: unknown, status = 200) {
  const fetch = vi.fn().mockResolvedValue(Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe("MMR index", () => {
  it("requests only the same-origin index and preserves optional fields", async () => {
    const data = { ...index, buckets: [11, 0], games: 12, ratedPlayers: 40 };
    const fetch = request(data);
    await expect(fetchMmrIndex()).resolves.toEqual(data);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/mmr-data/s3/index.json", expect.objectContaining({ mode: "same-origin" }));
  });

  it.each([0, 1, 2, 3] as const)("requests only the manifest for season %i", async (season) => {
    const fetch = request({ ...index, season });
    await expect(fetchMmrIndex(season)).resolves.toMatchObject({ season });
    expect(fetch).toHaveBeenCalledWith(`/mmr-data/s${season}/index.json`, expect.anything());
  });

  it("keeps season Master ladder cuts from the manifest", async () => {
    const data = { ...index, apex: { challenger: 2173, grandmaster: 2110 } };
    request(data);
    await expect(fetchMmrIndex()).resolves.toEqual(data);
  });

  it.each([{ generation: "../escape" }, { generation: "a%2fb" }, { shards: 255 },
    { season: undefined }, { season: 2 }, { season: "3" },
    { players: -1 }, { ratedPlayers: "50" }, { buckets: [256] }, { updatedAt: null }, { version: 2 },
    { apex: { challenger: 2000, grandmaster: 2100 } },
    { apex: { challenger: "2184", grandmaster: 2110 } }])(
    "rejects an invalid manifest %j", async (change) => {
      request({ ...index, ...change });
      await expect(fetchMmrIndex()).rejects.toThrow();
    },
  );
});

describe("MMR shard lookup", () => {
  it("uses the first SHA-256 UTF-8 byte in the URL and requires the entire digest to match", async () => {
    const fetch = request({ [sameBucket]: [999, 44, 0], [hash]: [1950, 7, 4] });
    await expect(findMmr({ ...index, buckets: [11] }, id)).resolves.toEqual({ score: 1950, games: 7, wins: 4 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/mmr-data/s3/20261206/0b.json", expect.objectContaining({
      mode: "same-origin", redirect: "error",
    }));
    request({ [sameBucket]: [999, 44, 0] });
    await expect(findMmr(index, id)).resolves.toBeNull();
  });

  it("isolates old and current seasons even with identical generation, digest and prefix", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url === "/mmr-data/s0/20261206/0b.json") return Response.json({ [hash]: [1555, 2, 1] });
      if (url === "/mmr-data/s3/20261206/0b.json") return Response.json({ [hash]: [1700, 25, 16] });
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetch);
    await expect(findMmr({ ...index, season: 0 }, id)).resolves.toMatchObject({ score: 1555 });
    await expect(findMmr(index, id)).resolves.toMatchObject({ score: 1700 });
  });

  it("never fetches a shard for an empty index or a bucket known to be absent", async () => {
    const fetch = request({});
    await expect(findMmr({ ...index, players: 0, ratedPlayers: 50 }, id)).resolves.toBeNull();
    await expect(findMmr({ ...index, buckets: [0] }, id)).resolves.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("distinguishes a missing listed shard from an unlisted sparse 404", async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(null, { status: 404 })));
    vi.stubGlobal("fetch", fetch);
    await expect(findMmr(index, id)).resolves.toBeNull();
    await expect(findMmr({ ...index, buckets: [11] }, id)).rejects.toThrow("404");
  });

  it("keeps an optional summoner icon from a 4-tuple shard row", async () => {
    request({ [hash]: [1950, 7, 4, 29] });
    await expect(findMmr(index, id)).resolves.toEqual({ score: 1950, games: 7, wins: 4, profileIconId: 29 });
  });

  it.each([[100, 1, 2], [100, -1, 0], ["100", 3, 0], [1200], [100, 1, 0, -1], null].map((row) => ({ row })))(
    "treats a damaged matching row as an error, not a missing account (%j)", async ({ row }) => {
      request({ [hash]: row });
      await expect(findMmr(index, id)).rejects.toThrow();
    },
  );

  it("surfaces non-JSON, transport errors and non-success responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html></html>")));
    await expect(findMmr(index, id)).rejects.toThrow();
    request({}, 503);
    await expect(findMmr(index, id)).rejects.toThrow("503");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(findMmr(index, id)).rejects.toThrow("offline");
  });
});

describe("MMR lookup API", () => {
  it("posts the original Riot ID with the season and generation, without following redirects", async () => {
    const fetch = request({ state: "found", score: 1575, games: 5, wins: 3 });
    const riotId = "  P eng U #Kr1 ";
    const signal = new AbortController().signal;
    await expect(requestMmrLookup({ ...index, season: 0 }, riotId, signal))
      .resolves.toEqual({ state: "found", record: { score: 1575, games: 5, wins: 3 } });
    expect(fetch).toHaveBeenCalledWith("/api/mmr/lookup", expect.objectContaining({
      method: "POST", mode: "same-origin", redirect: "error", cache: "no-store", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ riotId, season: 0, generation: index.generation }),
    }));
  });

  it.each([[200, "missing"], [202, "pending"], [503, "unavailable"]] as const)(
    "distinguishes HTTP %i / %s", async (status, state) => {
      request({ state }, status);
      await expect(requestMmrLookup(index, id)).resolves.toEqual({ state });
    },
  );

  it.each([[503, { state: "missing" }], [404, { state: "missing" }], [200, { state: "pending" }],
    [200, { state: "found", score: 1300, games: 2, wins: 3 }], [200, {}]] as const)(
    "rejects unexpected HTTP/state pairs or damaged results (%i, %j)", async (status, data) => {
      request(data, status);
      await expect(requestMmrLookup(index, id)).rejects.toThrow();
    },
  );
});
