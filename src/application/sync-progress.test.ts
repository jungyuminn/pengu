import { describe, expect, it } from "vitest";
import { localStatsLabel, matchHistoryLabel } from "./sync-progress";

describe("sync progress labels", () => {
  it("names the local publish and match steps", () => {
    expect(localStatsLabel()).toBe("데이터 받아오는 중...");
    expect(matchHistoryLabel()).toBe("데이터 받아오는 중...");
  });
});
