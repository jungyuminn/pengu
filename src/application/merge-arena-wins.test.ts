import { describe, expect, it } from "vitest";
import { mergeArenaMatches, mergeArenaSeen, mergeArenaWins } from "./merge-arena-wins";

describe("mergeArenaWins", () => {
  it("keeps the newest wins first and fills missing champion ids", () => {
    const merged = mergeArenaWins(
      [win(1, 10, 81), win(2, 20, 0)],
      [win(2, 20, 22), win(3, 30, 1)],
    );
    expect(merged.map((row) => row.gameId)).toEqual([3, 2, 1]);
    expect(merged[1]?.championId).toBe(22);
  });
});

describe("mergeArenaMatches", () => {
  it("keeps the newest arena games first", () => {
    expect(mergeArenaMatches(
      [match(1, 10, 2)],
      [match(3, 30, 1), match(1, 10, 2)],
      2,
    ).map((row) => row.gameId)).toEqual([3, 1]);
  });
});

describe("mergeArenaSeen", () => {
  it("prefers newly scanned ids and drops duplicates", () => {
    expect(mergeArenaSeen([1, 2, 2], [3, 1], 4)).toEqual([3, 1, 2]);
  });
});

function win(gameId: number, playedAt: number, championId: number) {
  return { gameId, playedAt, championId };
}

function match(gameId: number, playedAt: number, placement: number) {
  return { gameId, playedAt, championId: 22, placement, kills: 1, deaths: 0, assists: 2, augmentIds: [] as number[] };
}
