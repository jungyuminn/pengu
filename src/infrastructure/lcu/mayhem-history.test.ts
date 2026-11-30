import { describe, expect, it } from "vitest";
import { LcuMayhemHistory } from "./mayhem-history";

describe("LcuMayhemHistory", () => {
  it("loads missing game boards together instead of one by one", async () => {
    let inflight = 0;
    let peak = 0;
    const source = new LcuMayhemHistory(async (path) => {
      if (path.includes("/lol-summoner/")) return summoner();
      if (path.includes("/matches?")) {
        return { games: [listed(1), listed(2), listed(3)] };
      }
      inflight += 1;
      peak = Math.max(peak, inflight);
      await delay(40);
      inflight -= 1;
      return detail(Number(path.split("/").at(-1)));
    });

    const profile = await source.fetchRecent(new Set(), 1);
    expect(profile?.matches.map((row) => row.gameId)).toEqual([1, 2, 3]);
    expect(peak).toBeGreaterThan(1);
  });

  it("skips a game that already has a stored board", async () => {
    const paths: string[] = [];
    const source = new LcuMayhemHistory(async (path) => {
      paths.push(path);
      if (path.includes("/lol-summoner/")) return summoner();
      if (path.includes("/matches?")) return { games: [listed(11), listed(12)] };
      return detail(Number(path.split("/").at(-1)));
    });

    const profile = await source.fetchRecent(new Set([11]), 1);
    expect(paths.some((path) => path.endsWith("/games/11"))).toBe(false);
    expect(paths.some((path) => path.endsWith("/games/12"))).toBe(true);
    expect(profile?.matches.map((row) => row.gameId)).toEqual([12]);
  });
});

function summoner() {
  return { puuid: "me", gameName: "펭귄", tagLine: "KR1", profileIconId: 29 };
}

function listed(gameId: number) {
  return { gameId, queueId: 2400, gameCreation: gameId };
}

function detail(gameId: number) {
  return {
    gameId,
    queueId: 2400,
    gameCreation: gameId,
    participantIdentities: [
      { participantId: 1, player: { puuid: "foe", gameName: "상대" } },
      { participantId: 2, player: { puuid: "me", gameName: "펭귄" } },
    ],
    participants: [
      { participantId: 1, championId: 1, stats: { win: false } },
      { participantId: 2, championId: 81, stats: { win: true } },
    ],
  };
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
