import { describe, expect, it } from "vitest";
import {
  CHALLENGER_PAGE_SIZE, challengerPageCount, challengerPageForRank, parseChallengerBoard,
  sliceChallengerPage,
} from "./mmr-ladder";

describe("Challenger board file", () => {
  it("keeps rank, score and optional Riot ID and rejects an account hash", () => {
    expect(parseChallengerBoard([
      { rank: 1, score: 2387, games: 63, wins: 62, id: "펭구#KR1", icon: 29 },
      { rank: 2, score: 2300, games: 10, wins: 8 },
    ])).toEqual([
      { rank: 1, score: 2387, games: 63, wins: 62, id: "펭구#KR1", icon: 29 },
      { rank: 2, score: 2300, games: 10, wins: 8 },
    ]);
    expect(() => parseChallengerBoard([{ rank: 1, score: 1, games: 1, wins: 1, icon: -1 }])).toThrow();
    expect(() => parseChallengerBoard([{ rank: 1, score: 1, games: 1, wins: 1, id: "a".repeat(64) }])).toThrow();
    expect(() => parseChallengerBoard([{ rank: 2, score: 1, games: 1, wins: 1 }])).toThrow();
  });

  it("splits the board into pages of fifty", () => {
    const rows = Array.from({ length: 300 }, (_, i) => ({
      rank: i + 1, score: 2400 - i, games: 10, wins: 6,
    }));
    expect(CHALLENGER_PAGE_SIZE).toBe(50);
    expect(challengerPageCount(rows.length)).toBe(6);
    expect(challengerPageForRank(1)).toBe(1);
    expect(challengerPageForRank(51)).toBe(2);
    expect(challengerPageForRank(300)).toBe(6);
    expect(sliceChallengerPage(rows, 2).rows.map(row => row.rank)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 51),
    );
    expect(sliceChallengerPage(rows, 99).page).toBe(6);
  });
});
