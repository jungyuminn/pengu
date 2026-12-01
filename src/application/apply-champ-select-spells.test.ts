import { describe, expect, it } from "vitest";
import { ApplyChampionSelectSpells } from "./apply-champ-select-spells";

describe("ApplyChampionSelectSpells", () => {
  it("writes flash on F once per champion", async () => {
    const writes: Array<[number, number]> = [];
    const apply = new ApplyChampionSelectSpells(
      { pairFor: async () => [4, 32] },
      {
        setSpells: async (left, right) => {
          writes.push([left, right]);
          return true;
        },
      },
    );

    await apply.apply(157);
    await apply.apply(157);
    expect(writes).toEqual([[32, 4]]);
  });

  it("retries a failed write on the next champion", async () => {
    let attempts = 0;
    const apply = new ApplyChampionSelectSpells(
      { pairFor: async () => [32, 4] },
      {
        setSpells: async () => {
          attempts += 1;
          return attempts >= 2;
        },
      },
    );

    await apply.apply(81);
    apply["nextTry"] = 0;
    await apply.apply(81);
    apply["nextTry"] = 0;
    await apply.apply(81);
    expect(attempts).toBe(2);
  });

  it("skips a champion with no collected pair", async () => {
    let writes = 0;
    const apply = new ApplyChampionSelectSpells(
      { pairFor: async () => null },
      {
        setSpells: async () => {
          writes += 1;
          return true;
        },
      },
    );

    await apply.apply(1);
    await apply.apply(1);
    expect(writes).toBe(0);
  });

  it("applies the next champion after a reroll", async () => {
    const champions: number[] = [];
    const apply = new ApplyChampionSelectSpells(
      { pairFor: async (id) => (id === 157 ? [32, 4] : [6, 32]) },
      {
        setSpells: async () => {
          champions.push(champions.length);
          return true;
        },
      },
    );
    await apply.apply(157);
    await apply.apply(81);
    expect(champions).toHaveLength(2);
  });

  it("clears applied champions when champ select ends", async () => {
    let writes = 0;
    const apply = new ApplyChampionSelectSpells(
      { pairFor: async () => [32, 4] },
      {
        setSpells: async () => {
          writes += 1;
          return true;
        },
      },
    );
    await apply.apply(157);
    apply.reset();
    await apply.apply(157);
    expect(writes).toBe(2);
  });
});
