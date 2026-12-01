import { describe, expect, it } from "vitest";
import { HttpPublishedStats } from "./published-stats-http";

describe("HttpPublishedStats", () => {
  it("loads champion details from a single bundle", async () => {
    const original = globalThis.fetch;
    const paths: string[] = [];
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      paths.push(url);
      if (url.endsWith("/champions.json")) {
        return new Response(JSON.stringify({ 1: { detail: { championId: 1, name: "애니" } } }), { status: 200 });
      }
      return new Response("missing", { status: 404 });
    }) as typeof fetch;
    try {
      const source = new HttpPublishedStats("http://stats.example", "");
      const first = await source.champion(1);
      const second = await source.champion(1);
      expect("detail" in first && first.detail.name).toBe("애니");
      expect(second).toBe(first);
      expect(paths.filter((row) => row.endsWith("/champions.json"))).toHaveLength(1);
    } finally {
      globalThis.fetch = original;
    }
  });
});
