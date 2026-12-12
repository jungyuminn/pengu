import { describe, expect, it } from "vitest";
import { LiveCdragonAugmentIcons } from "./live-augment-icons";

describe("LiveCdragonAugmentIcons", () => {
  it("indexes live catalog rows by id", async () => {
    const icons = new LiveCdragonAugmentIcons(async () => [
      {
        id: 9001,
        augmentLargeIconPath: "/lol-game-data/assets/ASSETS/UX/Cherry/Augments/Icons/New_large.png",
      },
    ]);
    expect((await icons.fetch()).get(9001)).toContain("cherry/augments/icons/new_large.png");
  });

  it("returns an empty map when the catalog fails", async () => {
    const icons = new LiveCdragonAugmentIcons(async () => {
      throw new Error("offline");
    });
    expect((await icons.fetch()).size).toBe(0);
  });
});
