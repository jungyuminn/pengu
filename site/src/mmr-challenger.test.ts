import { describe, expect, it } from "vitest";
import { parseChallengerBoard } from "./mmr-challenger";

describe("Challenger board file", () => {
  it("keeps rank, score and optional Riot ID and rejects an account hash", () => {
    expect(parseChallengerBoard([
      { rank: 1, score: 2387, games: 63, wins: 62, id: "펭구#KR1" },
      { rank: 2, score: 2300, games: 10, wins: 8 },
    ])).toEqual([
      { rank: 1, score: 2387, games: 63, wins: 62, id: "펭구#KR1" },
      { rank: 2, score: 2300, games: 10, wins: 8 },
    ]);
    expect(() => parseChallengerBoard([{ rank: 1, score: 1, games: 1, wins: 1, id: "a".repeat(64) }])).toThrow();
    expect(() => parseChallengerBoard([{ rank: 2, score: 1, games: 1, wins: 1 }])).toThrow();
  });
});
