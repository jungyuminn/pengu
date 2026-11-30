import { describe, expect, it } from "vitest";
import {
  gradesFromRawScores,
  MAX_SHRINKAGE_K,
  rankIdsByRawScore,
  rawScore,
  scoredGradesByGroups,
  shrinkageK,
} from "./grade-score";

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

describe("rawScore", () => {
  it("is the adjusted win rate as a percent", () => {
    expect(rawScore(55, 100, 0.5, 0)).toBeCloseTo(55);
    expect(rawScore(7, 10, 0.5, 0)).toBeCloseTo(70);
  });
});

describe("rankIdsByRawScore", () => {
  it("keeps a short 70% ahead of a long 55% when the table already has real spread", () => {
    const ids = [1, 2, 3];
    const wins = new Map([
      [1, 7],
      [2, 55],
      [3, 40],
    ]);
    const games = new Map([
      [1, 10],
      [2, 100],
      [3, 100],
    ]);
    expect(rankIdsByRawScore(ids, wins, games)[0]).toBe(1);
  });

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

  it("shrinks the same win rate more when many holders share a few matches", () => {
    const ids = [1, 2, 3];
    const wins = new Map([
      [1, 48],
      [2, 48],
      [3, 40],
    ]);
    const holders = new Map([
      [1, 80],
      [2, 80],
      [3, 80],
    ]);
    const matches = new Map([
      [1, 20],
      [2, 80],
      [3, 80],
    ]);
    expect(rankIdsByRawScore(ids, wins, holders, matches)[0]).toBe(2);
  });
});

describe("gradesFromRawScores", () => {
  it("labels the top 6% S, 30% A, 72% B, 96% C, and the rest D", () => {
    const scores = new Map(Array.from({ length: 100 }, (_, index) => [index + 1, 100 - index]));
    const grades = gradesFromRawScores(scores);
    const counts = { S: 0, A: 0, B: 0, C: 0, D: 0 };
    for (const grade of grades.values()) counts[grade] += 1;
    expect(counts).toEqual({ S: 6, A: 24, B: 42, C: 24, D: 4 });
    expect(grades.get(1)).toBe("S");
    expect(grades.get(7)).toBe("A");
    expect(grades.get(31)).toBe("B");
    expect(grades.get(73)).toBe("C");
    expect(grades.get(97)).toBe("D");
  });

  it("uses B when every score is the same", () => {
    expect(gradesFromRawScores(new Map([[1, 50], [2, 50]])).get(1)).toBe("B");
  });
});

describe("scoredGradesByGroups", () => {
  it("grades each group on its own table", () => {
    const wins = new Map([
      [1, 60],
      [2, 40],
      [3, 60],
      [4, 40],
    ]);
    const games = new Map([
      [1, 100],
      [2, 100],
      [3, 100],
      [4, 100],
    ]);
    const { grades } = scoredGradesByGroups(
      [
        [1, 2],
        [3, 4],
      ],
      wins,
      games,
    );
    expect(grades.get(1)).toBe("S");
    expect(grades.get(3)).toBe("S");