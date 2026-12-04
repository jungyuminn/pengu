import { describe, expect, it } from "vitest";
import { augmentNumericId, lookupText } from "./augment-texts";

describe("augmentNumericId", () => {
  it("prefers numericId over the string key", () => {
    expect(augmentNumericId({ id: "ARAM_BacktoBasics", numericId: 1004 })).toBe(1004);
  });

  it("reads a numeric champion-detail id", () => {
    expect(augmentNumericId({ id: 1004 })).toBe(1004);
  });
});

describe("lookupText", () => {
  it("uses the catalog before a stored description", () => {
    expect(lookupText(1004, "옛설명", new Map([[1004, "궁극기를 사용할 수 없습니다."]]))).toBe(
      "궁극기를 사용할 수 없습니다.",
    );
  });
});
