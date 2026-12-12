import { describe, expect, it } from "vitest";
import { PreferLocalAugmentIcons, preferLocalAugmentIcons } from "./prefer-local-augment-icons";

describe("preferLocalAugmentIcons", () => {
  it("keeps bundled urls and fills missing ids from live", () => {
    const merged = preferLocalAugmentIcons(
      new Map([[1, "../../../assets/augments/old.png"]]),
      new Map([
        [1, "https://cd/old.png"],
        [2, "https://cd/new.png"],
      ]),
    );
    expect(merged.get(1)).toBe("../../../assets/augments/old.png");
    expect(merged.get(2)).toBe("https://cd/new.png");
  });
});

describe("PreferLocalAugmentIcons", () => {
  it("uses live urls when the local map is empty", async () => {
    const icons = new PreferLocalAugmentIcons(
      { fetch: async () => new Map() },
      { fetch: async () => new Map([[9, "https://cd/nine.png"]]) },
    );
    expect((await icons.fetch()).get(9)).toBe("https://cd/nine.png");
  });
});
