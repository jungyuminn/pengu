import { describe, expect, it } from "vitest";
import { itemLabel, itemTip } from "./items";

describe("itemLabel", () => {
  it("uses the catalog name when the published name is empty", () => {
    expect(itemLabel({ id: 3118, name: "" }, new Map([[3118, "악의"]]))).toBe("악의");
  });

  it("keeps an existing korean name", () => {
    expect(itemLabel({ id: 3118, name: "악의" }, new Map())).toBe("악의");
  });

  it("falls back to the id", () => {
    expect(itemLabel({ id: 3118, name: "" }, new Map())).toBe("3118");
  });
});

describe("itemTip", () => {
  it("joins the catalog name and description", () => {
    expect(
      itemTip(
        { id: 3118, name: "" },
        { names: new Map([[3118, "악의"]]), texts: new Map([[3118, "주문력이 증가합니다."]]), golds: new Map() },
      ),
    ).toBe("악의\n주문력이 증가합니다.");
  });
});
