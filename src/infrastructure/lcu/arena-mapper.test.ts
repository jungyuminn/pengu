import { describe, expect, it } from "vitest";
import { mapArenaGame } from "./arena-mapper";

describe("mapArenaGame", () => {
  it("keeps a first-place cherry game and skips later placements", () => {
    expect(mapArenaGame(game({ placement: 1, championId: 22, kills: 8, playerAugment1: 32 }), "me")).toEqual({
      kind: "played",
      match: {
        gameId: 9,
        playedAt: 100,
        championId: 22,
        placement: 1,
        kills: 8,
        deaths: 0,
        assists: 0,
        augmentIds: [32],
      },
    });
    expect(mapArenaGame(game({ placement: 2, win: true, championId: 22 }), "me")).toMatchObject({
      kind: "played",
      match: { championId: 22, placement: 2 },
    });
  });

  it("loads the board when team placement is missing instead of trusting the win flag", () => {
    expect(mapArenaGame(game({ win: true, championId: 81 }), "me")).toEqual({ kind: "unknown", gameId: 9 });
    expect(mapArenaGame(game({ subteamPlacement: 1, win: false, championId: 81 }), "me")).toMatchObject({
      kind: "played",
      match: { championId: 81, placement: 1 },
    });
    expect(mapArenaGame({ gameId: 9, queueId: 1750 }, "me")).toEqual({ kind: "unknown", gameId: 9 });
    expect(mapArenaGame({ gameId: 9, queueId: 2400 }, "me")).toEqual({ kind: "ignore" });
  });
});

function game(stats: {
  placement?: number;
  subteamPlacement?: number;
  win?: boolean;
  championId: number;
  kills?: number;
  playerAugment1?: number;
}) {
  return {
    gameId: 9,
    gameCreation: 100,
    queueId: 1700,
    gameMode: "CHERRY",
    participantIdentities: [{ participantId: 1, player: { puuid: "me" } }],
    participants: [{ participantId: 1, championId: stats.championId, stats }],
  };
}
