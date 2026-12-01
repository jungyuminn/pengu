import { describe, expect, it } from "vitest";
import { PreferRemoteStats } from "./prefer-remote-stats";
import type { ChampionDetail } from "../../domain/champion-detail";
import type { StatsSnapshot } from "../../domain/augment";
import type { AppSettings } from "../../application/ports";

const settings = (url?: string): { read: () => Promise<AppSettings> } => ({
  read: async () => ({ overlayEnabled: true, overlayScale: 1, theme: "dark", statsUrl: url }),
});

describe("PreferRemoteStats", () => {
  it("uses local publish when no remote url is set", async () => {
    const calls: string[] = [];
    await new PreferRemoteStats(
      settings(),
      { execute: async () => { calls.push("local"); } },
      { read: async () => null, write: async () => undefined },
      { read: async () => null, write: async () => undefined },
    ).execute();
    expect(calls).toEqual(["local"]);
  });

  it("pulls the fallback url when settings omit statsUrl", async () => {
    const snapshot = {
      patch: "16.23",
      source: "local",
      champions: [{ id: 1, name: "애니" }],
      augments: [],
    } as unknown as StatsSnapshot;
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/stats.json")) {
        return new Response(JSON.stringify(snapshot), { status: 200 });
      }
      if (url.endsWith("/champions.json")) {
        return new Response(JSON.stringify({
          1: { detail: { championId: 1, name: "애니" } as ChampionDetail },
        }), { status: 200 });
      }
      return new Response("missing", { status: 404 });
    }) as typeof fetch;
    const written: { snapshot?: StatsSnapshot } = {};
    try {
      await new PreferRemoteStats(
        settings(),
        { execute: async () => { throw new Error("local"); } },
        { read: async () => null, write: async (value) => { written.snapshot = value; } },
        { read: async () => null, write: async () => undefined },
        () => undefined,
        "http://stats.example",
      ).execute();
    } finally {
      globalThis.fetch = original;
    }
    expect(written.snapshot?.patch).toBe("16.23");
  });
});
