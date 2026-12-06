import { describe, expect, it } from "vitest";
import { upcomingNotice } from "./soon";

describe("upcomingNotice", () => {
  it("tells arena visitors the page is not ready", () => {
    expect(upcomingNotice("arena")).toBe("아직 준비중");
  });

  it("does not block live pages", () => {
    expect(upcomingNotice("mmr")).toBeNull();
    expect(upcomingNotice("mayhem")).toBeNull();
    expect(upcomingNotice("stats")).toBeNull();
    expect(upcomingNotice("")).toBeNull();
  });
});
