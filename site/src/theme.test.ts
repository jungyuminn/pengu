import { describe, expect, it } from "vitest";
import { asThemePreference, resolvedTheme } from "./theme";

describe("asThemePreference", () => {
  it("keeps light, dark, and system", () => {
    expect(asThemePreference("light")).toBe("light");
    expect(asThemePreference("dark")).toBe("dark");
    expect(asThemePreference("system")).toBe("system");
  });

  it("falls back to dark", () => {
    expect(asThemePreference(null)).toBe("dark");
    expect(asThemePreference("auto")).toBe("dark");
  });
});

describe("resolvedTheme", () => {
  it("uses the explicit choice", () => {
    expect(resolvedTheme("light", false)).toBe("light");
    expect(resolvedTheme("dark", true)).toBe("dark");
  });

  it("follows the system when asked", () => {
    expect(resolvedTheme("system", true)).toBe("light");
    expect(resolvedTheme("system", false)).toBe("dark");
  });
});
