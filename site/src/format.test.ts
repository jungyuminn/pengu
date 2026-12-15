import { beforeEach, describe, expect, it } from "vitest";
import { appearancesLabel, inferredSample, pct, sampleCountLabel, statsHeadline, syncedLabel, tipAttr, tipAttrs, wrTone } from "./format";
import { applyLocale } from "./locale";

beforeEach(() => applyLocale("ko"));

describe("syncedLabel", () => {
  it("prints the Seoul calendar date", () => {
    expect(syncedLabel("2026-12-01T15:00:00.000Z")).toBe("2026.12.02 00:00 기준");
    expect(syncedLabel("")).toBe("");
  });
});

describe("pct", () => {
  it("formats a rate", () => {
    expect(pct(51.36)).toBe("51.4%");
    expect(pct(3.6, 2)).toBe("3.60%");
    expect(pct(null)).toBe("-");
  });
});

describe("sampleCountLabel", () => {
  it("scales collected games for the headline only", () => {
    expect(sampleCountLabel(50)).toBe("500건");
    expect(appearancesLabel(50)).toBe("50");
    expect(inferredSample(null, 50, 100)).toBe(50);
    expect(inferredSample(12, 50, 100)).toBe(12);
  });
});

describe("statsHeadline", () => {
  it("prints the scaled sample count", () => {
    expect(statsHeadline("16.23", 1766867).count).toBe("17,668,670");
  });

  it("uses a dash only when the sample is missing", () => {
    expect(statsHeadline("16.23", null).count).toBe("—");
  });
});

describe("tipAttr", () => {
  it("stores newlines for the hover tooltip", () => {
    expect(tipAttr("악의\n주문력이 증가합니다.")).toBe(
      ' data-tip="악의&#10;주문력이 증가합니다."',
    );
  });

  it("skips empty text", () => {
    expect(tipAttr("")).toBe("");
    expect(tipAttr(null)).toBe("");
  });
});

describe("tipAttrs", () => {
  it("puts the name in the title and the body in the tip", () => {
    expect(tipAttrs("악의", "주문력이 증가합니다.", "item")).toBe(
      ' data-tip-kind="item" data-tip-title="악의" data-tip="주문력이 증가합니다."',
    );
    expect(tipAttrs("사신의 대가", "파종", "item", { gold: 2750, icon: "https://example/6333.png" })).toBe(
      ' data-tip-kind="item" data-tip-title="사신의 대가" data-tip-gold="2750" data-tip-icon="https://example/6333.png" data-tip="파종"',
    );
  });

  it("keeps a name-only hover", () => {
    expect(tipAttrs("기본으로 돌아가기", "", "augment")).toBe(
      ' data-tip-kind="augment" data-tip-title="기본으로 돌아가기" data-tip="기본으로 돌아가기"',
    );
    expect(tipAttrs("기본으로 돌아가기", "궁극기를 쓸 수 없습니다.", "augment", { icon: "https://example/a.png" })).toBe(
      ' data-tip-kind="augment" data-tip-title="기본으로 돌아가기" data-tip-icon="https://example/a.png" data-tip="궁극기를 쓸 수 없습니다."',
    );
  });
});

describe("wrTone", () => {
  it("splits high, mid, and low", () => {
    expect(wrTone(54)).toBe("high");
    expect(wrTone(50.4)).toBe("mid");
    expect(wrTone(48)).toBe("low");
    expect(wrTone(null)).toBe("mid");
  });
});
