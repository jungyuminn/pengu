import { describe, expect, it } from "vitest";
import { formatItemText } from "./item-text";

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
