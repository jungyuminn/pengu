import { patchNotesLabel } from "../domain/patch-notes";
import { sampleCountLabel } from "../domain/sample-count";

export { sampleCountLabel };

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
