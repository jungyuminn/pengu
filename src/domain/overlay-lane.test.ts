import { describe, expect, it } from "vitest";
import { overlayLaneFor } from "./overlay-lane";

describe("overlayLaneFor", () => {
  it("sends mayhem and arena onto separate overlay lanes", () => {
    expect(overlayLaneFor(2400, "KIWI")).toBe("mayhem");
    expect(overlayLaneFor(null, "KIWI")).toBe("mayhem");
    expect(overlayLaneFor(1700, "CHERRY")).toBe("arena");
    expect(overlayLaneFor(1750)).toBe("arena");
    expect(overlayLaneFor(null, "CHERRY")).toBe("arena");
    expect(overlayLaneFor(450, "ARAM")).toBe("none");
    expect(overlayLaneFor()).toBe("none");
  });
});
