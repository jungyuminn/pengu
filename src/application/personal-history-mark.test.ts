import { describe, expect, it } from "vitest";
import type { ArenaProfile } from "../domain/arena";
import type { MayhemProfile } from "../domain/mayhem";
import { personalHistoryMark } from "./personal-history-mark";

describe("personalHistoryMark", () => {
  it("changes when a new mayhem or arena game is stored", () => {
    const mayhem = profile({ gameId: 1 });
    const arena = arenaProfile({ gameId: 8 });
    const before = personalHistoryMark(mayhem, arena);
    expect(personalHistoryMark({ ...mayhem, record: [{ gameId: 2, win: true }] }, arena)).not.toBe(
      before,
    );
    expect(
      personalHistoryMark(mayhem, {
        ...arena,
        matches: [{ ...arena.matches![0]!, gameId: 9 }],
      }),
    ).not.toBe(before);
  });
});

function profile(row: { gameId: number }): MayhemProfile {
  return {
    puuid: "p",
    gameName: "펭귄",
    tagLine: "KR1",
    matches: [
      {
        gameId: row.gameId,
        playedAt: 1,
        championId: 1,
        win: true,
        kills: 1,
        deaths: 0,
        assists: 0,
        durationSec: 1,
        augmentIds: [],
        players: [],
      },
    ],
    record: [{ gameId: row.gameId, win: true }],
  };
}

function arenaProfile(row: { gameId: number }): ArenaProfile {
  return {
    puuid: "p",
    gameName: "펭귄",
    tagLine: "KR1",
    wins: [],
    seen: [row.gameId],
    matches: [
      {
        gameId: row.gameId,
        playedAt: 1,
        championId: 81,
        placement: 2,
        kills: 1,
        deaths: 0,
        assists: 0,
        augmentIds: [1],
      },
    ],
  };
}
