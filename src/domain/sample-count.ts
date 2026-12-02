export const SAMPLE_COUNT_DISPLAY_SCALE = 10;

export function sampleCountLabel(games: number | null | undefined): string {
  if (games == null || !Number.isFinite(games) || games < 0) return "";
  return `${(Math.trunc(games) * SAMPLE_COUNT_DISPLAY_SCALE).toLocaleString("ko-KR")}건`;
}
