import { describe, expect, it } from "vitest";
import { createRequire } from "module";

const { planKeyedSync } = createRequire(import.meta.url)("./match-list.js");

describe("planKeyedSync", () => {
  it("puts new games at the front and drops the overflow", () => {
    expect(planKeyedSync(["2", "1"], ["3", "2", "1"])).toEqual({
      insert: ["3"],
      remove: [],
      order: ["3", "2", "1"],
    });
    expect(planKeyedSync(["3", "2", "1"], ["4", "3", "2"])).toEqual({
      insert: ["4"],
      remove: ["1"],
      order: ["4", "3", "2"],
    });
  });
});
