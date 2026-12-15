import { describe, expect, it } from "vitest";
import { formatItemGold, formatItemText, parseItemTooltip, splitItemTipBody } from "./item-text";

describe("formatItemText", () => {
  it("keeps stats from the html description instead of the short plaintext", () => {
    expect(
      formatItemText({
        plaintext: "치명타 확률이 대폭 증가합니다.",
        description:
          "<mainText><stats>공격력 <attention>75</attention><br>치명타 확률 <attention>25%</attention></stats><br><br></mainText>",
      }),
    ).toBe("공격력 75\n치명타 확률 25%");
  });

  it("keeps unique effects under the stats block", () => {
    expect(
      formatItemText({
        plaintext: "취급주의",
        description:
          "<mainText><stats>공격력 <attention>36</attention><br>체력 <attention>333</attention></stats><br><br><passive>주문 검</passive><br>다음 기본 공격이 추가 피해를 입힙니다.</mainText>",
      }),
    ).toBe("공격력 36\n체력 333\n\n주문 검\n다음 기본 공격이 추가 피해를 입힙니다.");
  });

  it("fills missing html stats from the numeric stats object", () => {
    expect(
      formatItemText({
        plaintext: "전투에서 벗어나 있을 때는 이동 속도가 대폭 상승합니다.",
        description: "",
        stats: { FlatMovementSpeedMod: 45 },
      }),
    ).toBe("이동 속도 45\n\n전투에서 벗어나 있을 때는 이동 속도가 대폭 상승합니다.");
  });

  it("does not duplicate stats when the html already has them", () => {
    expect(
      formatItemText({
        description: "<stats>공격 속도 <attention>30%</attention></stats>",
        stats: { PercentAttackSpeedMod: 0.3 },
      }),
    ).toBe("공격 속도 30%");
  });
});

const DEATHS_DANCE =
  "<mainText><stats>적응형 능력치 <attention>40</attention><br>공격 속도 <attention>50%</attention><br>이동 속도 <attention>5%</attention></stats><br><br><passive>파종</passive><br>모든 공격의 공격 속도가 15% 증가합니다.<br><br><passive>수확</passive><br><OnHit>적중 시</OnHit> , 최대 체력 비례 고정 피해를 입힙니다.</mainText>";

describe("parseItemTooltip", () => {
  it("splits stats and named passives", () => {
    expect(parseItemTooltip({ description: DEATHS_DANCE })).toEqual({
      stats: ["적응형 능력치 40", "공격 속도 50%", "이동 속도 5%"],
      sections: [
        { heading: "파종", body: "모든 공격의 공격 속도가 15% 증가합니다." },
        { heading: "수확", body: "적중 시 , 최대 체력 비례 고정 피해를 입힙니다." },
      ],
    });
  });

  it("keeps an inline passive mention inside another effect", () => {
    expect(
      parseItemTooltip({
        description:
          "<stats>공격력 <attention>60</attention></stats><br><br><passive>반항</passive><br>죽으면 <passive>고통 무시</passive>의 효과가 사라집니다.",
      }).sections,
    ).toEqual([{ heading: "반항", body: "죽으면 고통 무시의 효과가 사라집니다." }]);
  });
});

describe("splitItemTipBody", () => {
  it("reads formatted stats and passives", () => {
    expect(splitItemTipBody(formatItemText({ description: DEATHS_DANCE }))).toEqual({
      stats: ["적응형 능력치 40", "공격 속도 50%", "이동 속도 5%"],
      sections: [
        { heading: "파종", body: "모든 공격의 공격 속도가 15% 증가합니다." },
        { heading: "수확", body: "적중 시 , 최대 체력 비례 고정 피해를 입힙니다." },
      ],
    });
  });
});

describe("formatItemGold", () => {
  it("adds a thousands separator", () => {
    expect(formatItemGold(2750, "골드")).toBe("2,750 골드");
    expect(formatItemGold(0, "골드")).toBe("");
  });
});
