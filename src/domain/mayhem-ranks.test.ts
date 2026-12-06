import { describe, expect, it } from "vitest";
import { CHALLENGER_SIZE, GRANDMASTER_SIZE, MASTER_FLOOR } from "./mayhem-ranks";

describe("estimated rank caps", () => {
  it("keeps a 300-player Challenger ladder and a 1,000-player Grandmaster band", () => {
    expect(CHALLENGER_SIZE).toBe(300);
    expect(GRANDMASTER_SIZE).toBe(1000);
    expect(MASTER_FLOOR).toBe(2100);
  });
});
