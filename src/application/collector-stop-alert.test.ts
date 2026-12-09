import { describe, expect, it } from "vitest";
import { collectorStopAlert } from "./collector-stop-alert";

describe("collectorStopAlert", () => {
  it("skips a user stop and usage errors", () => {
    expect(collectorStopAlert(new Error("stopped"), true)).toBeNull();
    expect(collectorStopAlert(new Error("Pengu 통계 수집기\n  resume"))).toBeNull();
    expect(collectorStopAlert(new Error("재개할 작업이 없습니다."))).toBeNull();
    expect(collectorStopAlert(new Error("진행 중인 작업이 있습니다. resume 또는 abandon을 사용하세요."))).toBeNull();
    expect(collectorStopAlert(new Error("알림 메일이 없습니다. alert.json에 to와 pass를 넣으세요."))).toBeNull();
  });

  it("explains client disconnects", () => {
    expect(collectorStopAlert(new Error("LCU timeout"))).toBe("롤 클라이언트가 응답하지 않아 수집기가 멈췄습니다.");
    expect(collectorStopAlert(new Error("connect ECONNREFUSED 127.0.0.1:1234"))).toBe(
      "롤 클라이언트 연결이 끊겨 수집기가 멈췄습니다.",
    );
    expect(collectorStopAlert(new Error("connect EADDRINUSE 127.0.0.1:49439"))).toBe(
      "롤 클라이언트 연결이 끊겨 수집기가 멈췄습니다.",
    );
    expect(collectorStopAlert(new Error("LCU 429"))).toBe("롤 클라이언트 요청이 막혀 수집기가 멈췄습니다.");
  });

  it("explains GGQ stops without calling them client errors", () => {
    expect(collectorStopAlert(new Error("GGQ 403"), false, "ggq")).toBe("GGQ 오류로 수집기가 멈췄습니다. (GGQ 403)");
    expect(collectorStopAlert(new Error("GGQ 429"), false, "ggq")).toBe("GGQ 요청이 막혀 수집기가 멈췄습니다.");
    expect(collectorStopAlert(new Error("getaddrinfo ENOTFOUND an2.lol.api.ggq.gg"), false, "ggq")).toBe(
      "GGQ 연결이 끊겨 수집기가 멈췄습니다.",
    );
    expect(collectorStopAlert(new Error("stopped"), true, "ggq")).toBeNull();
  });
});
