import { describe, expect, it } from "vitest";
import { comparePatches, newestPatch, versionPatch } from "./collection-match";

describe("patch versions", () => {
  it("reads the major.minor pair and compares numerically", () => {
    expect(versionPatch("16.23.841.8428")).toBe("16.23");
    expect(versionPatch("16.9")).toBe("16.9");
    expect(versionPatch("bad")).toBeNull();
    expect(comparePatches("16.9", "16.23")).toBeLessThan(0);
    expect(comparePatches("16.24", "16.23")).toBeGreaterThan(0);
    expect(comparePatches("16.23", "16.23")).toBe(0);
  });

  it("picks the highest patch number, not the most common one", () => {
    expect(newestPatch(["16.22", "16.23", "16.9"])).toBe("16.23");
    expect(newestPatch(["16.23", "16.24"])).toBe("16.24");
    expect(newestPatch([null, "16.23"])).toBe("16.23");
    expect(newestPatch([])).toBeNull();
  });
});