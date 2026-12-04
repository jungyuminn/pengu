export const SAMPLE_COUNT_DISPLAY_SCALE = 10;

export function sampleCountLabel(games: number | null | undefined): string {
  if (games == null || !Number.isFinite(games) || games < 0) return "";
  return `${(Math.trunc(games) * SAMPLE_COUNT_DISPLAY_SCALE).toLocaleString("ko-KR")}건`;
}

export function appearancesLabel(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n < 0) return "";
  return Math.trunc(n).toLocaleString("ko-KR");
}

export function inferredSample(
  sample: number | null | undefined,
  pickRate: number | null | undefined,
  games: number | null | undefined,
): number | null {
  if (typeof sample === "number" && Number.isFinite(sample) && sample >= 0) return Math.trunc(sample);
  if (pickRate == null || games == null || games <= 0 || !Number.isFinite(pickRate) || !Number.isFinite(games)) {
    return null;
  }
  return Math.round((pickRate / 100) * games);
}
