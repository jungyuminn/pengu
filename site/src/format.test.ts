import { describe, expect, it } from "vitest";
import { appearancesLabel, inferredSample, pct, sampleCountLabel, syncedLabel, tipAttr, wrTone } from "./format";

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

describe("wrTone", () => {
  it("splits high, mid, and low", () => {
    expect(wrTone(54)).toBe("high");
    expect(wrTone(50.4)).toBe("mid");
    expect(wrTone(48)).toBe("low");
    expect(wrTone(null)).toBe("mid");
  });
});
