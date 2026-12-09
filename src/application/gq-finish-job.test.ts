import { describe, expect, it } from "vitest";
import { gqFinishJob } from "./gq-finish-job";

describe("gqFinishJob", () => {
  it("advances when the page saved a current-patch game", () => {
    expect(gqFinishJob(1, 1, true)).toBe("advance");
  });

  it("finishes a current-patch page that added nothing", () => {
    expect(gqFinishJob(0, 8, true)).toBe("done");
    expect(gqFinishJob(0, 8, false)).toBe("done");
  });

  it("parks an all-old page only after a new-patch rewind", () => {
    expect(gqFinishJob(0, 0, false)).toBe("done");
    expect(gqFinishJob(0, 0, true)).toBe("park");
  });
});
