import { describe, expect, it } from "vitest";
import { gradesFromRawScores, MAX_SHRINKAGE_K, rankIdsByRawScore, shrinkageK } from "./grade-score";

describe("shrinkageK", () => {
  it("is zero without at least two samples", () => {
    expect(shrinkageK([], [])).toBe(0);
    expect(shrinkageK([10], [20])).toBe(0);
  });

  it("caps when observed spread is just sampling noise", () => {
    expect(shrinkageK([5000, 5000], [10000, 10000])).toBe(MAX_SHRINKAGE_K);
  });

  it("is 0.25 divided by leftover win-rate variance", () => {
    expect(shrinkageK([450_000, 550_000], [1_000_000, 1_000_000])).toBeCloseTo(50);
  });
});

describe("rankIdsByRawScore", () => {
  it("ranks a long 55% ahead of a 40-game 70% when the table is mostly average", () => {
    const ids = [1, 2];
    const wins = new Map([[1, 28], [2, 5500]]);
    const games = new Map([[1, 40], [2, 10000]]);
    for (let id = 10; id < 40; id++) {
      ids.push(id);
      wins.set(id, 5000);
      games.set(id, 10000);
    }
    expect(rankIdsByRawScore(ids, wins, games)[0]).toBe(2);
  });

  it("trusts the same win rate less when many holders share a few matches", () => {
    const ids = [1, 2];
    const wins = new Map([[1, 48], [2, 48]]);
    const holders = new Map([[1, 80], [2, 80]]);
    const matches = new Map([[1, 20], [2, 80]]);
    expect(rankIdsByRawScore(ids, wins, holders, matches)).toEqual([2, 1]);
  });
});

describe("gradesFromRawScores", () => {
  it("labels outliers by distance from the table mean", () => {
    const grades = gradesFromRawScores(
      new Map([
        [1, 53],
        [2, 50],
        [3, 50],
        [4, 50],
        [5, 47],
      ]),
    );
    expect(grades.get(1)).toBe("S");
    expect(grades.get(2)).toBe("B");
    expect(grades.get(5)).toBe("D");
  });

  it("uses B when every score is the same", () => {
    expect(gradesFromRawScores(new Map([[1, 50], [2, 50]])).get(1)).toBe("B");
  });
});
