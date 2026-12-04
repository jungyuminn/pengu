import type { ChampionStat, OverlayChampion, OverlayItem } from "./champion";
import type { Grade } from "./grade";

export type { ChampionStat, OverlayChampion, OverlayItem } from "./champion";

export type Rarity = "silver" | "gold" | "prismatic" | "unknown";

export function rarityFromLabel(value: string | number | undefined): Rarity {
  const text = String(value ?? "").toLowerCase();
  if (text.includes("prism") || text.includes("프리즘") || text === "2") return "prismatic";
  if (text.includes("gold") || text.includes("골드") || text === "1") return "gold";
  if (text.includes("silver") || text.includes("실버") || text === "0") return "silver";
  return "unknown";
}

const PERSONAL_SKILL_AUGMENT_PREFIX = "GoH_PentakillAug_";
const PERSONAL_SKILL_AUGMENT_IDS = new Set([3170, 3171, 3172, 3173, 3176]);

export function isPersonalSkillAugment(row: { id?: string | number | null; numericId?: number | null }): boolean {
  const key = String(row.id ?? "");
  if (key.startsWith(PERSONAL_SKILL_AUGMENT_PREFIX)) return true;
  const numeric = row.numericId ?? (typeof row.id === "number" ? row.id : Number(key));
  return Number.isInteger(numeric) && PERSONAL_SKILL_AUGMENT_IDS.has(numeric);
}

export type StatsSource = "local";

export interface AugmentNames {
  ko: string;
  en: string;
}

export interface AugmentStat {
  id: string;
  numericId: number | null;
  names: AugmentNames;
  rarity: Rarity;
  grade: Grade;
  pickRate: number | null;
  winRate: number | null;
  sample: number | null;
  score?: number | null;
  iconUrl?: string | null;
}

export interface StatsSnapshot {
  patch: string;
  source: StatsSource;
  syncedAt: string;
  attribution: string;
  games?: number | null;
  augments: AugmentStat[];
  champions: ChampionStat[];
}

export function isLocalSnapshot(snapshot: StatsSnapshot | null | undefined): snapshot is StatsSnapshot {
  return snapshot?.source === "local";
}

export interface OverlayCard {
  slot: number;
  query: string;
  augment: AugmentStat | null;
  catalogRank: number | null;
  catalogTotal: number | null;
  advice: string | null;
}

export interface OverlayView {
  visible: boolean;
  champion: OverlayChampion | null;
  source: StatsSource | null;
  cards: OverlayCard[];
  build: OverlayItem[];
  notice?: string;
  armCards?: boolean;
}
