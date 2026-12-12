import { describe, expect, it } from "vitest";
import { seasonMayhemRecord } from "./mayhem";
import { mayhemSeason } from "./mayhem-seasons";

describe("Mayhem content seasons", () => {
  it.each([
    ["15.20",null], ["15.21",0], ["15.24.9",0], ["16.2",0], ["16.3",1], ["16.11",1],
    ["16.12",2], ["16.20",2], ["16.21",3], ["16.23",3], ["26.21",3], ["unknown",null],
  ] as const)("%s belongs to %s", (patch, season) => expect(mayhemSeason(patch)).toBe(season));
});

describe("seasonMayhemRecord", () => {
  it("keeps the current season and drops older patches", () => {
    expect(
      seasonMayhemRecord([
        { gameId: 1, win: true, patch: "16.23" },
        { gameId: 2, win: false, patch: "16.11" },
        { gameId: 3, win: true },
      ]).map((row) => row.gameId),
    ).toEqual([1]);
  });
});
