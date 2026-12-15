import { describe, expect, it } from "vitest";
import { qwertyChoseong, qwertyToHangul } from "./qwerty-hangul";

describe("qwerty hangul", () => {
  it("composes full 영타 and leftover choseong", () => {
    expect(qwertyToHangul("qpdls")).toBe("베인");
    expect(qwertyToHangul("qmfcm")).toBe("블츠");
    expect(qwertyToHangul("rmfrk")).toBe("글가");
    expect(qwertyToHangul("qd")).toBe("ㅂㅇ");
  });

  it("drops vowels for 영타 초성", () => {
    expect(qwertyChoseong("qd")).toBe("ㅂㅇ");
    expect(qwertyChoseong("qpdl")).toBe("ㅂㅇ");
    expect(qwertyChoseong("qc")).toBe("ㅂㅊ");
  });
});
