import { t } from "./copy.js";
import { localeTag } from "./locale.js";

const CLIENT_MAJOR_MIN = 15;
const CLIENT_MAJOR_MAX = 19;
const CHOSEONG = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const LEADING_JAMO = "ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄋᄌᄍᄎᄏᄐᄑᄒ";

export function patchLabel(patch: string): string {
  const trimmed = patch.trim();
  const match = /^(\d+)(\..*)?$/.exec(trimmed);
  if (!match) return trimmed;
  const major = Number(match[1]);
  if (!Number.isInteger(major) || major < CLIENT_MAJOR_MIN || major > CLIENT_MAJOR_MAX) {
    return trimmed;
  }
  return `${major + 10}${match[2] ?? ""}`;
}

const SAMPLE_COUNT_DISPLAY_SCALE = 10;

export function gamesAmount(games: number | null | undefined): string {
  if (games == null || !Number.isFinite(games) || games < 0) return "";
  return (Math.trunc(games) * SAMPLE_COUNT_DISPLAY_SCALE).toLocaleString(localeTag());
}

export function sampleCountLabel(games: number | null | undefined): string {
  const amount = gamesAmount(games);
  return amount ? `${amount}${t("format.count")}` : "";
}

export function appearancesLabel(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n < 0) return "";
  return Math.trunc(n).toLocaleString(localeTag());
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

export function syncedLabel(syncedAt: string): string {
  const at = new Date(syncedAt);
  if (Number.isNaN(at.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}.${pick("month")}.${pick("day")} ${pick("hour")}:${pick("minute")} ${t("format.asOf")}`;
}

export function statsHeadline(patch: string, games: number | null | undefined): {
  count: string;
  note: string;
} {
  const n = gamesAmount(games);
  const p = patchLabel(patch);
  return {
    count: n || "—",
    note: p ? t("format.patch", { n: p }) : "",
  };
}

export function pct(value: number | null | undefined, digits = 1): string {
  return value == null || !Number.isFinite(value) ? "-" : `${value.toFixed(digits)}%`;
}

export function wrTone(value: number | null | undefined): "high" | "mid" | "low" {
  if (value == null || !Number.isFinite(value)) return "mid";
  if (value >= 52) return "high";
  if (value < 50) return "low";
  return "mid";
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function tipAttr(text: string | null | undefined): string {
  if (!text) return "";
  return ` data-tip="${escapeHtml(text).replaceAll("\n", "&#10;")}"`;
}

export function normalizeSearch(value: string): string {
  return toCompatJamo(value.normalize("NFKC").toLowerCase()).replace(
    /[\s"'`~!@#$%^&*()[\]{};:,.<>/?\\|_+=-]+/g,
    "",
  );
}

export function choseong(value: string): string {
  let result = "";
  for (const char of value) {
    const lead = LEADING_JAMO.indexOf(char);
    if (lead >= 0) {
      result += CHOSEONG[lead] ?? "";
      continue;
    }
    const code = char.charCodeAt(0) - 0xac00;
    if (code >= 0 && code <= 11171) {
      result += CHOSEONG[Math.floor(code / 588)] ?? "";
      continue;
    }
    const compat = toCompatJamo(char);
    if (CHOSEONG.includes(compat)) result += compat;
  }
  return result;
}

function toCompatJamo(value: string): string {
  let result = "";
  for (const char of value) {
    const lead = LEADING_JAMO.indexOf(char);
    result += lead >= 0 ? (CHOSEONG[lead] ?? char) : char;
  }
  return result;
}
