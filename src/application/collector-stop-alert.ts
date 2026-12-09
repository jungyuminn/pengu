export function collectorStopAlert(error: unknown, aborted = false, kind = ""): string | null {
  if (aborted) return null;
  const text = error instanceof Error ? error.message : String(error ?? "");
  if (!text.trim()) return kind === "ggq" ? "GGQ 수집기가 멈췄습니다." : "수집기가 멈췄습니다.";
  if (text.includes("Pengu 통계 수집기")) return null;
  if (text.includes("재개할 작업이 없습니다") || text.includes("진행 중인 작업이 있습니다")) return null;
  if (text.includes("64자리 시드") || text.includes("알림 메일")) return null;
  if (kind === "ggq") return ggqStopAlert(text);
  if (text === "LCU timeout" || /timeout/i.test(text)) return "롤 클라이언트가 응답하지 않아 수집기가 멈췄습니다.";
  if (/ECONNREFUSED|ECONNRESET|EADDRINUSE|ENOTFOUND|EPIPE/.test(text)) {
    return "롤 클라이언트 연결이 끊겨 수집기가 멈췄습니다.";
  }
  if (/^LCU 429\b/.test(text) || text.includes("LCU 요청 대기")) {
    return "롤 클라이언트 요청이 막혀 수집기가 멈췄습니다.";
  }
  if (text.startsWith("LCU ")) return `롤 클라이언트 오류로 수집기가 멈췄습니다. (${text})`;
  return text.includes("수집기") ? text : `수집기가 멈췄습니다. ${text}`;
}

function ggqStopAlert(text: string): string {
  if (/timeout/i.test(text)) return "GGQ가 응답하지 않아 수집기가 멈췄습니다.";
  if (/ECONNREFUSED|ECONNRESET|ENOTFOUND|EPIPE|fetch failed/i.test(text)) {
    return "GGQ 연결이 끊겨 수집기가 멈췄습니다.";
  }
  if (/^GGQ 429\b/.test(text)) return "GGQ 요청이 막혀 수집기가 멈췄습니다.";
  if (/^GGQ \d+/.test(text)) return `GGQ 오류로 수집기가 멈췄습니다. (${text})`;
  return text.includes("수집기") ? text : `GGQ 수집기가 멈췄습니다. ${text}`;
}
