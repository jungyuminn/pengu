import { describe, expect, it } from "vitest";
import { isPersonalSkillAugment } from "./augment";

describe("isPersonalSkillAugment", () => {
  it("drops pentakill personal skill upgrades", () => {
    expect(isPersonalSkillAugment({ id: "GoH_PentakillAug_Q", numericId: 3170 })).toBe(true);
    expect(isPersonalSkillAugment({ id: "GoH_PentakillAug_Generic", numericId: 3176 })).toBe(true);
    expect(isPersonalSkillAugment({ numericId: 3171 })).toBe(true);
    expect(isPersonalSkillAugment({ id: "ARAM_HeavyHitter", numericId: 1181 })).toBe(false);
    expect(isPersonalSkillAugment({ id: "BEES", numericId: 1001 })).toBe(false);
  });
});
