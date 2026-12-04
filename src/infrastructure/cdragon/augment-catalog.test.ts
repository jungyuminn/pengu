import { describe, expect, it } from "vitest";
import { mapCherryAugments } from "./augment-catalog";

describe("mapCherryAugments", () => {
  it("keeps silver gold prismatic names and drops event rows", () => {
    const augments = mapCherryAugments(
      [
        {
          id: 1062,
          augmentNameId: "ARAM_OmniSoul",
          nameTRA: "전능의 영혼",
          rarity: "kPrismatic",
          augmentLargeIconPath: "/lol-game-data/assets/ASSETS/Characters/TFT16/HUD/Icons/Augments/OmniSoul.png",
        },
        { id: 1001, augmentNameId: "BEES", nameTRA: "벌이다!!!", rarity: "kGold" },
        { id: 3170, augmentNameId: "GoH_PentakillAug_Q", nameTRA: "헤비", rarity: "kGold" },
        { id: 9, augmentNameId: "EventPick", nameTRA: "이벤트", rarity: "kEventChoice" },
      ],
      [
        { id: 1062, nameTRA: "Omni Soul" },
        { id: 1001, nameTRA: "BEES!!!" },
      ],
    );
    expect(augments).toHaveLength(2);
    expect(augments[0]).toMatchObject({
      numericId: 1062,
      names: { ko: "전능의 영혼", en: "Omni Soul" },
      rarity: "prismatic",
      iconUrl: "https://raw.communitydragon.org/latest/game/assets/characters/tft16/hud/icons/augments/omnisoul.png",
    });
    expect(augments[1]?.rarity).toBe("gold");
  });
});
