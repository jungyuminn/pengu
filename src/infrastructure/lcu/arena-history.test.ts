import { describe, expect, it } from "vitest";
import { LcuArenaHistory } from "./arena-history";

describe("LcuArenaHistory", () => {
  it("keeps first place and does not refetch games already seen", async () => {
    const paths: string[] = [];
    const source = new LcuArenaHistory(async (path) => {
      paths.push(path);
      if (path.includes("/lol-summoner/")) return { puuid: "me", gameName: "펭귄", tagLine: "KR1" };
      if (path.includes("/matches?")) return { games: [listed(11), listed(12), listed(13)] };
      return detail(Number(path.split("/").at(-1)));
    });
    const profile = await source.fetchRecent(new Set([11]), 1);
    expect(profile?.wins.map((row) => row.gameId)).toEqual([12]);
    expect(profile?.seen).toEqual([12, 13]);
    expect(profile?.matches.map((row) => [row.gameId, row.placement])).toEqual([[12, 1], [13, 3]]);
    expect(paths.some((path) => path.endsWith("/games/11"))).toBe(false);
    expect(paths.some((path) => path.endsWith("/games/12"))).toBe(true);
    expect(paths.some((path) => path.endsWith("/games/13"))).toBe(true);
  });

  it("uses the session list of 1000 games when catching up", async () => {
    const paths: string[] = [];
    const source = new LcuArenaHistory(
      async (path) => {
        paths.push(path);
        if (path.includes("/lol-summoner/")) return { puuid: "me", gameName: "펭귄", tagLine: "KR1" };
        if (path.includes("/entitlements/")) return { accessToken: "x".repeat(24) };
        if (path.includes("/matches?")) throw new Error("LCU list should not run");
        return detail(Number(path.split("/").at(-1)));
      },
      async () => ({
        arenaIds: async (_puuid: string, startIndex: number) => {
          if (startIndex !== 0) return { gameIds: [], nextPage: null };
          return { gameIds: [12, 13], nextPage: null };
        },
      }) as never,
    );
    const profile = await source.fetchRecent(new Set(), 5);
    expect(profile?.wins.map((row) => row.gameId)).toEqual([12]);
    expect(profile?.seen).toEqual([12, 13]);
    expect(profile?.matches.map((row) => row.gameId)).toEqual([12, 13]);
    expect(profile?.sessionCatchUp).toBe(true);
    expect(paths.some((path) => path.includes("/matches?"))).toBe(false);
  });
});

function listed(gameId: number) {
  return { gameId, queueId: 1700, gameCreation: gameId };
}

function detail(gameId: number) {
  return {
    gameId,
    queueId: 1700,
    gameCreation: gameId,
    participantIdentities: [{ participantId: 1, player: { puuid: "me" } }],
    participants: [{
      participantId: 1,
      championId: 22,
      stats: { placement: gameId === 12 ? 1 : 3 },
    }],
  };
}
