import { patchNotesLabel } from "../domain/patch-notes";

const SAMPLE_COUNT_DISPLAY_SCALE = 100;

export function sampleCountLabel(games: number | null | undefined): string {
  if (games == null || !Number.isFinite(games) || games < 0) return "";
  return `${Math.trunc(games * SAMPLE_COUNT_DISPLAY_SCALE).toLocaleString("ko-KR")}판`;
}

export function dataRefreshLabel(syncedAt: string, patch = "", games?: number | null): string {
  const at = new Date(syncedAt);
  const time = Number.isNaN(at.getTime())
    ? "데이터 갱신: -"
    : `데이터 갱신: ${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  const extra = [patchNotesLabel(patch), sampleCountLabel(games)].filter(Boolean).join(" · ");
  return extra ? `${time} (${extra})` : time;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
