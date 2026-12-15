import { describe, expect, it } from "vitest";
import { challengerRows, ladderCuts, rankLadder } from "./mmr-challenger";

describe("Challenger board", () => {
  it("takes the highest 300 scores and never puts the account key in a public row", () => {
    const ratings = new Map(Array.from({ length: 4 }, (_, i) => [
      `ref${i}`, { score: 1600 + i, games: i + 1, wins: 1 },
    ] as const));
    const ranked = rankLadder(ratings);
    const labels = new Map([["ref3", "펭구#KR1"]]);
    const icons = new Map([["ref3", 29]]);
    expect(ladderCuts(ranked)).toEqual({ challenger: 1600, grandmaster: 1600 });
    expect(challengerRows(ranked, labels, icons)).toEqual([
      { rank: 1, score: 1603, games: 4, wins: 1, id: "펭구#KR1", icon: 29 },
      { rank: 2, score: 1602, games: 3, wins: 1 },
      { rank: 3, score: 1601, games: 2, wins: 1 },
      { rank: 4, score: 1600, games: 1, wins: 1 },
    ]);
    expect(JSON.stringify(challengerRows(ranked, labels))).not.toMatch(/ref/);
  });
});
