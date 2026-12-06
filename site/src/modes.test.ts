import { describe, expect, it } from "vitest";
import { MODE_LABELS } from "./modes";

describe("MODE_LABELS", () => {
  it("keeps spaces in the mayhem name", () => {
    expect(MODE_LABELS.mayhem).toBe("무작위 총력전: 아수라장");
  });
});
