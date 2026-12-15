import { t } from "./copy.js";
import { ddragonCdn } from "./stats.js";

export type MmrSeason = 0 | 1 | 2 | 3;
export const latestMmrSeason: MmrSeason = 3;
export const masterFloor = 2100;
export const challengerSize = 300;

export function isMmrSeason(value: unknown): value is MmrSeason {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function mmrTitle(season: MmrSeason): string {
  return season === 0 ? t("mmr.title.pre") : t("mmr.title.season", { n: season });
}

export function normalizeRiotId(raw: string): string | null {
  const parts = raw.normalize("NFKC").split("#");
  if (parts.length !== 2) return null;
  const [name, tag] = parts.map((part) => part.trim().toLowerCase().replace(/\s+/gu, ""));
  return name && tag ? `${name}#${tag}` : null;
}

export interface MmrApex {
  challenger: number;
  grandmaster: number;
}

const divisions = ["IV", "III", "II", "I"] as const;
const bands = [
  ["아이언", 1050, 1200], ["브론즈", 1200, 1350], ["실버", 1350, 1500], ["골드", 1500, 1650],
  ["플래티넘", 1650, 1800], ["에메랄드", 1800, 1950], ["다이아몬드", 1950, 2100],
] as const;

const thresholds = [
  ["아이언", -Infinity, "1,200 미만"], ["브론즈", 1200, "1,200–1,349"],
  ["실버", 1350, "1,350–1,499"], ["골드", 1500, "1,500–1,649"],
  ["플래티넘", 1650, "1,650–1,799"], ["에메랄드", 1800, "1,800–1,949"],
  ["다이아몬드", 1950, "1,950–2,099"], ["마스터", 2100, "2,100 이상"],
  ["그랜드마스터", 2250, "상위 1,000"], ["챌린저", 2400, "상위 300"],
] as const;

export const mmrTiers = thresholds.map(([name, min, range]) => ({ name, min, range }));

function withDivision(name: string, score: number, min: number, max: number): string {
  const clamped = Math.min(max - 1, Math.max(min, score));
  return `${name} ${divisions[Math.min(3, Math.floor((clamped - min) / (max - min) * 4))]}`;
}

export function tierForScore(score: number, apex?: MmrApex | null): string {
  if (apex) {
    if (score >= apex.challenger) return "챌린저";
    if (score >= apex.grandmaster) return "그랜드마스터";
    if (score >= masterFloor) return "마스터";
  } else if (score >= 2400) return "챌린저";
  else if (score >= 2250) return "그랜드마스터";
  else if (score >= masterFloor) return "마스터";
  for (let i = bands.length - 1; i >= 1; i--) {
    if (score >= bands[i][1]) return withDivision(bands[i][0], score, bands[i][1], bands[i][2]);
  }
  return withDivision("아이언", score, bands[0][1], bands[0][2]);
}

export function majorTier(rank: string): string {
  return mmrTiers.find((tier) => rank === tier.name || rank.startsWith(`${tier.name} `))?.name ?? rank;
}

const EMBLEM_SLUG: Record<string, string> = {
  아이언: "iron",
  브론즈: "bronze",
  실버: "silver",
  골드: "gold",
  플래티넘: "platinum",
  에메랄드: "emerald",
  다이아몬드: "diamond",
  마스터: "master",
  그랜드마스터: "grandmaster",
  챌린저: "challenger",
};

export function rankedEmblemUrl(rank: string): string | null {
  const slug = EMBLEM_SLUG[majorTier(rank)];
  return slug
    ? `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/images/${slug}.png`
    : null;
}

export interface MmrRecord {
  score: number;
  games: number;
  wins: number;
  profileIconId?: number;
}

export function profileIconUrl(id: number | null | undefined, patch = ""): string | null {
  if (id == null || !Number.isInteger(id) || id < 0) return null;
  return `${ddragonCdn(patch)}/img/profileicon/${id}.png`;
}
