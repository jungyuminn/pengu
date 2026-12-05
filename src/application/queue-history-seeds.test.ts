import { describe, expect, it, vi } from "vitest";
import { queueHistorySeeds } from "./queue-history-seeds";

describe("queue history seeds", () => {
  it("looks up riot ids and reports missing, queued, and in-flight", async () => {
    const lookup = vi.fn(async ({ gameName, tagLine }: { gameName: string; tagLine: string }) => {
      if (`${gameName}#${tagLine}` === "없는계정#KR1") return null;
      if (`${gameName}#${tagLine}` === "처리중#KR1") return { puuid: "busy", gameName, tagLine };
      return { puuid: "ok", gameName, tagLine };
    });
    const store = {
      queueAccountHistory: vi.fn((puuid: string) => puuid === "busy" ? "in-flight" as const : "queued" as const),
    };
    const result = await queueHistorySeeds(store, ["새계정#KR1", "없는계정#KR1", "처리중#KR1"], { lookup });
    expect(result.results).toEqual([
      { riotId: "새계정#KR1", status: "queued" },
      { riotId: "없는계정#KR1", status: "missing" },
      { riotId: "처리중#KR1", status: "in-flight" },
    ]);
  });
});
