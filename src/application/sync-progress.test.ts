import { describe, expect, it } from "vitest";
import { championBuildLabel, localStatsLabel, matchHistoryLabel, statsSyncLabel } from "./sync-progress";

describe("sync progress labels", () => {
  it("names the catalog, build, and match steps", () => {
    expect(statsSyncLabel()).toBe("증강·챔피언 통계 받는 중...");
    expect(championBuildLabel(12, 173)).toBe("챔피언 빌드 받는 중 (12/173)...");
    expect(matchHistoryLabel()).toBe("전적 받는 중...");
    expect(localStatsLabel()).toBe("로컬 수집 통계 적용하는 중...");
  });
});
