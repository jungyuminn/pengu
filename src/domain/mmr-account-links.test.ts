import { describe, expect, it } from "vitest";
import { linkedAccountCanonicals, remapMmrAccount } from "./mmr-account-links";

describe("MMR account links", () => {
  it("collapses a chain onto the lexicographically smallest hash", () => {
    const canonical = linkedAccountCanonicals([["c", "b"], ["a", "c"]]);
    expect([...canonical]).toEqual([["c", "a"], ["b", "a"]]);
    expect(remapMmrAccount("b", canonical)).toBe("a");
    expect(remapMmrAccount("a", canonical)).toBe("a");
  });

  it("ignores identical or empty pairs", () => {
    expect(linkedAccountCanonicals([["a", "a"], ["", "b"]]).size).toBe(0);
  });
});
