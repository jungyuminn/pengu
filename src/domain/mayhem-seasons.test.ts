import { describe, expect, it } from "vitest";
import { mayhemSeason } from "./mayhem-seasons";

describe("Mayhem content seasons", () => {
  it.each([
    ["15.20",null], ["15.21",0], ["15.24.9",0], ["16.2",0], ["16.3",1], ["16.11",1],
    ["16.12",2], ["16.20",2], ["16.21",3], ["16.23",3], ["26.21",3], ["unknown",null],
  ] as const)("%s belongs to %s", (patch, season) => expect(mayhemSeason(patch)).toBe(season));
});
