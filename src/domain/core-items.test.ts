import { describe, expect, it } from "vitest";
import { isCoreBagItem, topCoreItems } from "./core-items";

describe("topCoreItems", () => {
  it("keeps the most held non-boot items", () => {
    expect(isCoreBagItem(3006)).toBe(false);
    expect(isCoreBagItem(3340)).toBe(false);
    expect(isCoreBagItem(3078)).toBe(true);
    expect(
      topCoreItems(
        [
          { champion: 1, item: 3006, holders: 90 },
          { champion: 1, item: 3084, holders: 40 },
          { champion: 1, item: 3078, holders: 70 },
          { champion: 1, item: 3340, holders: 80 },
          { champion: 2, item: 3031, holders: 99 },
        ],
        1,
      ),
    ).toEqual([3078, 3084]);
  });
});
