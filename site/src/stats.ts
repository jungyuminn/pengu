import { STATS_ORIGIN } from "./patch-index.js";

export const STATS_URL = `${STATS_ORIGIN}/stats.json`;
export const DETAILS_URL = `${STATS_ORIGIN}/champions.json`;
export const DOWNLOADS = {
  windows: { url: "", label: "Windows" },
  mac: { url: "", label: "Mac" },
} as const;

export type Grade = "S" | "A" | "B" | "C" | "D";
export type Rarity = "silver" | "gold" | "prismatic";

export interface SiteChampion {
  id: number;
  key: string;
  names: { ko: string; en: string };
  iconUrl: string | null;
  grade: Grade;
  pickRate: number | null;
  winRate: number | null;
  sample?: number | null;
  score?: number | null;
}

export interface SiteAugment {
  id: string;
  numericId?: number | null;
  names: { ko: string; en: string };
  rarity: Rarity;
  grade: Grade;
  pickRate: number | null;
  winRate: number | null;
  sample: number | null;
  score?: number | null;
  iconUrl?: string | null;
}

export interface SiteNamedIcon {
  id?: number | null;
  key?: string;
  name: string;
  iconUrl: string | null;
  description?: string | null;
}

export interface SiteChampionAugment {
  id?: number | null;
  name: string;
  grade: Grade;
  rarity: string;
  pickRate: number | null;
  winRate: number | null;
  score?: number | null;
  iconUrl: string | null;
  description?: string | null;
}

export interface SiteItemBuild {
  recommended?: boolean;
  id: number;
  items: SiteNamedIcon[];
  sample: number;
  eligible?: number;
  pickRate?: number;
  winRate?: number;
  label?: string;
  options?: SiteNamedIcon[];
  armorOptions?: SiteNamedIcon[];
  mrOptions?: SiteNamedIcon[];
}

export interface SiteDetail {
  id: number;
  name: string;
  key: string;
  grade: Grade;
  pickRate: number | null;
  winRate: number | null;
  sample?: number | null;
  score?: number | null;
  augments: SiteChampionAugment[];
  coreItems: SiteNamedIcon[];
  itemBuilds?: SiteItemBuild[];
  summoners: SiteNamedIcon[];
  skillOrder: string;
  skills: SiteNamedIcon[];
}

export interface SiteStats {
  patch: string;
  syncedAt: string;
  games?: number | null;
  champions: SiteChampion[];
  augments: SiteAugment[];
}

const GRADES: Grade[] = ["S", "A", "B", "C", "D"];
const RARITIES: Rarity[] = ["silver", "gold", "prismatic"];
const SPELL_FILE: Record<number, string> = {
  1: "SummonerBoost",
  3: "SummonerExhaust",
  4: "SummonerFlash",
  6: "SummonerHaste",
  7: "SummonerHeal",
  11: "SummonerSmite",
  12: "SummonerTeleport",
  13: "SummonerMana",
  14: "SummonerDot",
  21: "SummonerBarrier",
  32: "SummonerSnowball",
};

function tierOf(grade: Grade): number {
  const index = GRADES.indexOf(grade);
  return index >= 0 ? index + 1 : 5;
}

function stat(value: number | null | undefined): number {
  return value ?? Number.NEGATIVE_INFINITY;
}

export function isGrade(value: string): value is Grade {
  return GRADES.includes(value as Grade);
}

export function isRarity(value: string): value is Rarity {
  return RARITIES.includes(value as Rarity);
}

export function sortByScore<T extends { score?: number | null; winRate: number | null; pickRate: number | null }>(
  rows: T[],
): T[] {
  return rows.slice().sort((left, right) => {
    const scores = stat(right.score) - stat(left.score);
    if (scores !== 0) return scores;
    const wins = stat(right.winRate) - stat(left.winRate);
    if (wins !== 0) return wins;
    return stat(right.pickRate) - stat(left.pickRate);
  });
}

export function sortChampions(champions: SiteChampion[]): SiteChampion[] {
  return sortByScore(champions);
}

export function ddragonCdn(patch: string): string {
  const match = /^(\d+\.\d+)/.exec(patch.trim());
  const version = match ? `${match[1]}.1` : "16.23.1";
  return `https://ddragon.leagueoflegends.com/cdn/${version}`;
}

export function pinCdragonUrl(url: string, patch: string, current = ""): string {
  const match = /^(\d+\.\d+)/.exec(patch.trim());
  if (!match) return url;
  if (current && patch === current) return url;
  const minor = match[1];
  return url
    .replace(/cdn\.communitydragon\.org\/latest\b/gi, `cdn.communitydragon.org/${minor}.1`)
    .replace(/raw\.communitydragon\.org\/latest\b/gi, `raw.communitydragon.org/${minor}`);
}

export function unpinCdragonUrl(url: string): string {
  return url
    .replace(/cdn\.communitydragon\.org\/\d+\.\d+(?:\.\d+)?\b/gi, "cdn.communitydragon.org/latest")
    .replace(/raw\.communitydragon\.org\/\d+\.\d+(?:\.\d+)?\b/gi, "raw.communitydragon.org/latest");
}

export function championIconUrl(
  champion: { id: number; key?: string; iconUrl?: string | null },
  patch = "",
): string {
  if (champion.key) {
    return `${ddragonCdn(patch)}/img/champion/${encodeURIComponent(champion.key)}.png`;
  }
  if (champion.iconUrl && /^https?:\/\//i.test(champion.iconUrl) && !/communitydragon\.org/i.test(champion.iconUrl)) {
    return champion.iconUrl;
  }
  return `https://cdn.communitydragon.org/latest/champion/${champion.id}/square`;
}

export function itemIconUrl(id: number, patch: string): string {
  return `${ddragonCdn(patch)}/img/item/${id}.png`;
}

export function spellIconUrl(id: number, patch: string): string | null {
  const file = SPELL_FILE[id];
  return file ? `${ddragonCdn(patch)}/img/spell/${file}.png` : null;
}

export function skillIconUrl(championKey: string, key: string, patch = "", current = ""): string {
  const match = /^(\d+\.\d+)/.exec(patch.trim());
  const live = Boolean(current && patch === current);
  const version = !live && match ? `${match[1]}.1` : "latest";
  return `https://cdn.communitydragon.org/${version}/champion/${encodeURIComponent(championKey)}/ability-icon/${key.toLowerCase()}`;
}

export function remoteIcon(url: string | null | undefined, patch = "", current = ""): string | null {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return pinCdragonUrl(url, patch, current);
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export async function loadStats(url = STATS_URL): Promise<SiteStats> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`stats ${response.status}`);
  const data = (await response.json()) as Partial<SiteStats> & { augments?: unknown };
  if (!Array.isArray(data.champions)) throw new Error("stats champions");
  return {
    patch: typeof data.patch === "string" ? data.patch : "",
    syncedAt: typeof data.syncedAt === "string" ? data.syncedAt : "",
    games: typeof data.games === "number" ? data.games : null,
    champions: data.champions.filter((row): row is SiteChampion => {
      return row != null && typeof row.id === "number" && isGrade(row.grade) && row.names != null;
    }),
    augments: Array.isArray(data.augments)
      ? (data.augments as unknown[]).filter((row): row is SiteAugment => {
          if (!row || typeof row !== "object") return false;
          const value = row as SiteAugment;
          return typeof value.id === "string" && isGrade(value.grade) && isRarity(value.rarity) && value.names != null;
        })
      : [],
  };
}

export async function loadDetails(url = DETAILS_URL): Promise<Map<number, SiteDetail>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`details ${response.status}`);
  const bundle = (await response.json()) as Record<string, unknown>;
  const details = new Map<number, SiteDetail>();
  for (const [key, raw] of Object.entries(bundle)) {
    const detail = unwrapDetail(raw);
    if (detail) details.set(detail.id || Number(key), detail);
  }
  return details;
}

export function unwrapDetail(raw: unknown): SiteDetail | null {
  if (!raw || typeof raw !== "object") return null;
  const boxed = raw as { detail?: unknown };
  const row = boxed.detail && typeof boxed.detail === "object" ? boxed.detail : raw;
  if (!row || typeof row !== "object") return null;
  const d = row as Partial<SiteDetail>;
  if (typeof d.id !== "number" || !isGrade(String(d.grade))) return null;
  return {
    id: d.id,
    name: typeof d.name === "string" ? d.name : "",
    key: typeof d.key === "string" ? d.key : "",
    grade: d.grade as Grade,
    pickRate: numberOrNull(d.pickRate),
    winRate: numberOrNull(d.winRate),
    sample: numberOrNull(d.sample),
    score: numberOrNull(d.score),
    augments: Array.isArray(d.augments) ? d.augments.filter(isChampionAugment) : [],
    coreItems: Array.isArray(d.coreItems) ? d.coreItems.filter(isNamedIcon) : [],
    itemBuilds: Array.isArray(d.itemBuilds) ? d.itemBuilds.filter(isItemBuild) : [],
    summoners: Array.isArray(d.summoners) ? d.summoners.filter(isNamedIcon) : [],
    skillOrder: typeof d.skillOrder === "string" ? d.skillOrder : "",
    skills: Array.isArray(d.skills) ? d.skills.filter(isNamedIcon) : [],
  };
}

function isNamedIcon(row: unknown): row is SiteNamedIcon {
  return row != null && typeof row === "object" && typeof (row as SiteNamedIcon).name === "string";
}

function isItemBuild(row: unknown): row is SiteItemBuild {
  if (!row || typeof row !== "object") return false;
  const value = row as SiteItemBuild;
  return typeof value.id === "number" && Array.isArray(value.items) && value.items.every(isNamedIcon)
    && (value.label == null || typeof value.label === "string")
    && [value.options,value.armorOptions,value.mrOptions].every(xs => xs == null || Array.isArray(xs) && xs.every(isNamedIcon));
}

function isChampionAugment(row: unknown): row is SiteChampionAugment {
  if (!row || typeof row !== "object") return false;
  const value = row as SiteChampionAugment;
  return typeof value.name === "string" && isGrade(String(value.grade));
}
