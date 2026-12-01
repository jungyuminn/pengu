import { describe, expect, it } from "vitest";
import { PullPublishedStats } from "./pull-published-stats";
import type { ChampionDetail } from "../domain/champion-detail";
import type { StatsSnapshot } from "../domain/augment";

describe("PullPublishedStats", () => {
  it("writes the snapshot and champion details", async () => {
    const snapshot = {
      patch: "16.22",
      source: "local",
      champions: [{ id: 1, name: "애니" }],
      augments: [],
    } as unknown as StatsSnapshot;
    const detail = { championId: 1, name: "애니" } as unknown as ChampionDetail;
    const stats: { written: StatsSnapshot | null } = { written: null };
    const details = new Map<number, ChampionDetail>();
    await new PullPublishedStats(
      {
        stats: async () => snapshot,
        champion: async (id) => ({ syncedAt: "now", detail: { ...detail, championId: id } as ChampionDetail }),
      },
      {
        read: async () => null,
        write: async (value) => { stats.written = value; },
      },
      {
        read: async () => null,
        write: async (id, value) => { details.set(id, value); },
      },
    ).execute();
    expect(stats.written?.patch).toBe("16.22");
    expect(details.get(1)?.name).toBe("애니");
  });
});
