import type { AugmentStat } from "./augment";
import { findChampionAugment } from "./champion-augment-grade";
import type { ChampionAugmentRow } from "./champion-detail";
import { tierNumber, type Grade } from "./grade";

export function augmentCatalogPlace(
  augments: AugmentStat[],
  id: string | null | undefined,
): { rank: number; total: number } | null {
  if (!id) return null;
  const hit = augments.find((row) => row.id === id);
  if (!hit) return null;
  return placeOf(
    augments.filter((row) => row.rarity === hit.rarity),
    (row) => row.id === id,
  );
}

export function augmentChampionPlace(
  rows: ChampionAugmentRow[],
  augment: AugmentStat,
): { rank: number; total: number } | null {
  const hit = findChampionAugment(augment, rows);
  if (!hit) return null;
  return placeOf(
    rows.filter((row) => row.rarity === hit.rarity),
    (row) => row === hit,
  );
}

function placeOf<T extends GradeSortRow>(
  rows: T[],
  same: (row: T) => boolean,
): { rank: number; total: number } | null {
  const total = rows.length;
  if (total <= 0) return null;
  const ordered = rows.slice().sort(compareGradeThenScore);
  const index = ordered.findIndex(same);
  if (index < 0) return null;
  return { rank: index + 1, total };
}

export type GradeSortRow = {
  grade: Grade;
  winRate: number | null;
  pickRate: number | null;
  score?: number | null;
};

export function compareGradeThenScore(left: GradeSortRow, right: GradeSortRow): number {
  if (left.score != null || right.score != null) {
    const scores = stat(right.score ?? null) - stat(left.score ?? null);
    if (scores !== 0) return scores;
    const wins = stat(right.winRate) - stat(left.winRate);
    if (wins !== 0) return wins;
    return stat(right.pickRate) - stat(left.pickRate);
  }
  return compareGradeThenWinRate(left, right);
}

export function compareGradeThenWinRate(left: GradeSortRow, right: GradeSortRow): number {
  const grade = tierNumber(left.grade) - tierNumber(right.grade);
  if (grade !== 0) return grade;
  const wins = stat(right.winRate) - stat(left.winRate);
  if (wins !== 0) return wins;
  return stat(right.pickRate) - stat(left.pickRate);
}

function stat(value: number | null): number {
  return value ?? Number.NEGATIVE_INFINITY;
}
