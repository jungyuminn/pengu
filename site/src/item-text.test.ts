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
});

describe("parseItemTooltip", () => {
  it("splits stats and named passives", () => {
    expect(
      parseItemTooltip({
        description:
          "<mainText><stats>적응형 능력치 <attention>40</attention><br>공격 속도 <attention>50%</attention></stats><br><br><passive>파종</passive><br>공격 속도가 증가합니다.</mainText>",
      }),
    ).toEqual({
      stats: ["적응형 능력치 40", "공격 속도 50%"],
      sections: [{ heading: "파종", body: "공격 속도가 증가합니다." }],
    });
  });
});

describe("splitItemTipBody", () => {
  it("reads formatted stats and passives", () => {
    expect(splitItemTipBody("적응형 능력치 40\n공격 속도 50%\n\n파종\n공격 속도가 증가합니다.")).toEqual({
      stats: ["적응형 능력치 40", "공격 속도 50%"],
      sections: [{ heading: "파종", body: "공격 속도가 증가합니다." }],
    });
  });
});

describe("formatItemGold", () => {
  it("adds a thousands separator", () => {
    expect(formatItemGold(2750, "골드")).toBe("2,750 골드");
  });
});
