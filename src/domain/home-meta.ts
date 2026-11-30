import type { AugmentStat } from "./augment";
import { compareGradeThenScore } from "./augment-place";
import type { ChampionStat } from "./champion";
import type { Grade } from "./grade";

const META_CHAMPIONS = 8;
const META_AUGMENTS = 10;

export function homeMetaChampions(champions: ChampionStat[]): ChampionStat[] {
  return takeStrong(champions, META_CHAMPIONS, true);
}

export function homeMetaAugments(augments: AugmentStat[]): AugmentStat[] {
  return takeStrong(augments, META_AUGMENTS, false);
}

function takeStrong<T extends { grade: Grade; winRate: number | null; pickRate: number | null; score?: number | null }>(
  rows: T[],
  limit: number,
  fillWithA: boolean,
): T[] {
  const ordered = [...rows].sort(compareGradeThenScore);
  if (rows.some((row) => row.score != null)) return ordered.slice(0, limit);
  const s = ordered.filter((row) => row.grade === "S");
  if (!fillWithA) return (s.length ? s : ordered.filter((row) => row.grade === "A")).slice(0, limit);
  const a = ordered.filter((row) => row.grade === "A");
  const strong = [...s, ...a];
  return (strong.length ? strong : ordered).slice(0, limit);
}

