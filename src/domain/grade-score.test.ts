import { describe, expect, it } from "vitest";
import {
  gradesFromRawScores,
  rankIdsByRawScore,
  rawScore,
  scoredGrades,
  scoredGradesByGroups,
} from "./grade-score";

describe("rawScore", () => {
  it("is extra wins above the table mean", () => {
    expect(rawScore(55, 100, 0.5)).toBeCloseTo(5);
    expect(rawScore(7, 10, 0.5)).toBeCloseTo(2);
  });
});

describe("rankIdsByRawScore", () => {
  it("ranks a common 58% ahead of a rare 61%", () => {
    const ids = [1, 2];
    const wins = new Map([
      [1, 793],
      [2, 8760],
    ]);
    const games = new Map([
      [1, 1300],
      [2, 15_000],
    ]);
    for (let id = 10; id < 40; id++) {
      ids.push(id);
      wins.set(id, 1000);
      games.set(id, 2000);
    }
    expect(rankIdsByRawScore(ids, wins, games)[0]).toBe(2);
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

  it("keeps a high-sample 45% below a low-sample 45%", () => {
    const ids = [1, 2];
    const wins = new Map([
      [1, 4500],
      [2, 72_000],
    ]);
    const games = new Map([
      [1, 10_000],
      [2, 160_000],
    ]);
    for (let id = 10; id < 40; id++) {
      ids.push(id);
      wins.set(id, 32_500);
      games.set(id, 65_000);
    }
    const scores = scoredGrades(ids, wins, games).scores;
    expect(scores.get(2)!).toBeLessThan(scores.get(1)!);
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
  });
});
