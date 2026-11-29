import type { AugmentStat, StatsSnapshot } from "../domain/augment";
import type { ChampionAugmentRow, ChampionDetail } from "../domain/champion-detail";
import type { ChampionStat } from "../domain/champion";
import type { CollectionRates } from "../domain/collection-rates";
import { compareGradeThenWinRate } from "../domain/augment-place";
import type { Grade } from "../domain/grade";
import { gradesFromRawScores, rawScoresForTable } from "../domain/grade-score";

export const MIN_CHAMPION_APPEARANCES = 40;
export const MIN_AUGMENT_HOLDERS = 80;
export const MIN_CHAMPION_AUGMENT_HOLDERS = 10;

export function ratePercent(wins: number, n: number): number | null {
  if (n <= 0) return null;
  return Math.round((wins / n) * 1000) / 10;
}

export function applyLocalRates(identity: StatsSnapshot, rates: CollectionRates, syncedAt: string): StatsSnapshot {
  const championRate = new Map<number, number>();
  const championWins = new Map<number, number>();
  const championGames = new Map<number, number>();
  for (const row of rates.champions) {
    championRate.set(row.champion, ratePercent(row.wins, row.appearances) ?? 0);
    championWins.set(row.champion, row.wins);
    championGames.set(row.champion, row.appearances);
  }
  const championScored = scoredGrades(
    identity.champions.map((row) => row.id),
    championWins,
    championGames,
    new Set(
      rates.champions.filter((row) => row.appearances >= MIN_CHAMPION_APPEARANCES).map((row) => row.champion),
    ),
  );

  const augmentRate = new Map<number, number>();
  const augmentWins = new Map<number, number>();
  const augmentHolders = new Map<number, number>();
  const augmentMatches = new Map<number, number>();
  for (const row of rates.augments) {
    augmentRate.set(row.augment, ratePercent(row.wins, row.holders) ?? 0);
    augmentWins.set(row.augment, row.wins);
    augmentHolders.set(row.augment, row.holders);
    augmentMatches.set(row.augment, row.matches);
  }
  const augmentScored = scoredGrades(
    identity.augments.flatMap((row) => (row.numericId ? [row.numericId] : [])),
    augmentWins,
    augmentHolders,
    new Set(rates.augments.filter((row) => row.holders >= MIN_AUGMENT_HOLDERS).map((row) => row.augment)),
    augmentMatches,
  );

  return {
    patch: rates.patch,
    source: "local",
    syncedAt,
    attribution: "로컬 수집",
    games: rates.games,
    augments: identity.augments.map((row) => overlayAugment(row, rates.games, augmentRate, augmentHolders, augmentScored)),
    champions: identity.champions.map((row) => overlayChampion(row, rates.games, championRate, championGames, championScored)),
  };
}

export function applyLocalChampionDetail(
  detail: ChampionDetail,
  rates: CollectionRates,
  snapshot: StatsSnapshot,
): ChampionDetail {
  const champ = snapshot.champions.find((row) => row.id === detail.id);
  const appearances = rates.champions.find((row) => row.champion === detail.id)?.appearances ?? 0;
  const local = rates.championAugments.filter((row) => row.champion === detail.id);
  const winRates = new Map(local.map((row) => [row.augment, ratePercent(row.wins, row.holders) ?? 0]));
  const wins = new Map(local.map((row) => [row.augment, row.wins]));
  const holders = new Map(local.map((row) => [row.augment, row.holders]));
  const matches = new Map(local.map((row) => [row.augment, row.matches]));
  const scored = scoredGrades(
    detail.augments.flatMap((row) => (row.id ? [row.id] : [])),
    wins,
    holders,
    new Set(local.filter((row) => row.holders >= MIN_CHAMPION_AUGMENT_HOLDERS).map((row) => row.augment)),
    matches,
  );

  return {
    ...detail,
    grade: champ?.grade ?? "C",
    pickRate: champ?.pickRate ?? null,
    winRate: champ?.winRate ?? null,
    patch: snapshot.patch,
    augments: detail.augments
      .map((row) => overlayChampionAugment(row, appearances, winRates, holders, scored))
      .sort(compareGradeThenWinRate),
  };
}

function overlayChampion(
  row: ChampionStat,
  games: number,
  winRates: Map<number, number>,
  appearances: Map<number, number>,
  scored: { grades: Map<number, Grade>; scores: Map<number, number> },
): ChampionStat {
  const n = appearances.get(row.id) ?? 0;
  return {
    ...row,
    grade: scored.grades.get(row.id) ?? "C",
    pickRate: ratePercent(n, games),
    winRate: n > 0 ? (winRates.get(row.id) ?? null) : null,
    score: scored.scores.get(row.id) ?? null,
  };
}

function overlayAugment(
  row: AugmentStat,
  games: number,
  winRates: Map<number, number>,
  holders: Map<number, number>,
  scored: { grades: Map<number, Grade>; scores: Map<number, number> },
): AugmentStat {
  const id = row.numericId;
  if (!id) {
    return { ...row, grade: "C", pickRate: null, winRate: null, sample: null, score: null };
  }
  const n = holders.get(id) ?? 0;
  return {
    ...row,
    grade: scored.grades.get(id) ?? "C",
    pickRate: ratePercent(n, games * 10),
    winRate: n > 0 ? (winRates.get(id) ?? null) : null,
    sample: n > 0 ? n : null,
    score: scored.scores.get(id) ?? null,
  };
}

function overlayChampionAugment(
  row: ChampionAugmentRow,
  appearances: number,
  winRates: Map<number, number>,
  holders: Map<number, number>,
  scored: { grades: Map<number, Grade>; scores: Map<number, number> },
): ChampionAugmentRow {
  if (!row.id) {
    return { ...row, grade: "C", pickRate: null, winRate: null, score: null };
  }
  const n = holders.get(row.id) ?? 0;
  return {
    ...row,
    grade: scored.grades.get(row.id) ?? "C",
    pickRate: ratePercent(n, appearances),
    winRate: n > 0 ? (winRates.get(row.id) ?? null) : null,
    score: scored.scores.get(row.id) ?? null,
  };
}

function scoredGrades(
  ids: number[],
  wins: Map<number, number>,
  trials: Map<number, number>,
  qualified: Set<number>,
  clusters?: Map<number, number>,
): { grades: Map<number, Grade>; scores: Map<number, number> } {
  const scores = rawScoresForTable(
    [...new Set(ids)].filter((id) => qualified.has(id)),
    wins,
    trials,
    clusters,
  );
  return { grades: gradesFromRawScores(scores), scores };
}
