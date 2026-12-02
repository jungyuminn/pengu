import { describe, expect, it } from "vitest";
import { pct, syncedLabel, wrTone } from "./format";

describe("syncedLabel", () => {
  it("prints the Seoul calendar date", () => {
    expect(syncedLabel("2026-12-01T15:00:00.000Z")).toBe("2026.12.02 갱신");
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

describe("wrTone", () => {
  it("splits high, mid, and low", () => {
    expect(wrTone(54)).toBe("high");
    expect(wrTone(50.4)).toBe("mid");
    expect(wrTone(48)).toBe("low");
    expect(wrTone(null)).toBe("mid");
  });
});
