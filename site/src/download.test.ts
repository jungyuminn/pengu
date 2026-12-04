import { describe, expect, it } from "vitest";
import { downloadOsFromHints, downloadOsFromUserAgent } from "./download";

describe("downloadOsFromUserAgent", () => {
  it("picks Windows on a PC", () => {
    expect(downloadOsFromUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")).toBe("windows");
  });

  it("picks Mac on macOS and iPhone", () => {
    expect(downloadOsFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("mac");
    expect(downloadOsFromUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("mac");
  });

  it("falls back to Windows on Android and Linux", () => {
    expect(downloadOsFromUserAgent("Mozilla/5.0 (Linux; Android 14)")).toBe("windows");
    expect(downloadOsFromUserAgent("Mozilla/5.0 (X11; Linux x86_64)")).toBe("windows");
  });
});

describe("downloadOsFromHints", () => {
  it("prefers the platform hint over a mismatched UA", () => {
    expect(downloadOsFromHints({ platform: "macOS", userAgent: "Windows NT 10.0" })).toBe("mac");
    expect(downloadOsFromHints({ platform: "Windows", userAgent: "Macintosh" })).toBe("windows");
  });

  it("uses the UA when the platform is not desktop", () => {
    expect(downloadOsFromHints({ platform: "Linux", userAgent: "X11; Linux x86_64" })).toBe("windows");
    expect(downloadOsFromHints({ platform: "iOS", userAgent: "iPhone" })).toBe("mac");
  });
});
