import { describe, expect, it } from "vitest";
import { champSelectChampionId } from "./champ-select";

describe("champSelectChampionId", () => {
  it("follows hover intent when the locked champion is stale", () => {
    expect(
      champSelectChampionId(8, {
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 8, championPickIntent: 267 }],
      }),
    ).toBe(267);
  });

  it("uses the locked champion when nothing is hovered", () => {
    expect(
      champSelectChampionId(222, {
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 157 }],
      }),
    ).toBe(157);
  });

  it("uses hover intent when nothing is locked", () => {
    expect(
      champSelectChampionId(0, {
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 0, championPickIntent: 222 }],
      }),
    ).toBe(222);
  });

  it("returns nothing when the player has not hovered a champion", () => {
    expect(champSelectChampionId(0, { localPlayerCellId: 1, myTeam: [{ cellId: 1 }] })).toBeNull();
  });
});
