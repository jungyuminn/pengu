import { describe, expect, it } from "vitest";
import { cleanAugmentDescription } from "./clean-augment-description";

describe("cleanAugmentDescription", () => {
  it("fills empty riot placeholders with readable korean", () => {
    expect(
      cleanAugmentDescription("사용한 마나의 @ManaToShieldPercent@만큼 @ShieldDuration@초 동안 보호막을 얻습니다."),
    ).toBe("사용한 마나에 비례해 잠시 동안 보호막을 얻습니다.");
  });

  it("drops in-game round counters", () => {
    expect(
      cleanAugmentDescription("적에게 피해를 입힙니다.\n\n이 라운드에 입힌 피해량: @f1@\n입힌 피해량: 총 @f2@"),
    ).toBe("적에게 피해를 입힙니다.");
  });

  it("strips spell-scoped placeholders", () => {
    expect(
      cleanAugmentDescription("이동 속도가 @spell.Augment_Homeguard:MovementSpeed*100@% 증가합니다."),
    ).toBe("이동 속도가 증가합니다.");
  });

  it("keeps real numbers", () => {
    expect(cleanAugmentDescription("3초 동안 최대 체력의 40%를 회복합니다.")).toBe(
      "3초 동안 최대 체력의 40%를 회복합니다.",
    );
  });
});
