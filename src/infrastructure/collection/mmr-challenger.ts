import type { MmrRating } from "../../domain/mayhem-mmr";
import { CHALLENGER_SIZE, GRANDMASTER_SIZE, type MmrApex } from "../../domain/mayhem-ranks";

export interface ChallengerRow {
  rank: number;
  score: number;
  games: number;
  wins: number;
  id?: string;
  icon?: number;
}

export function rankLadder(ratings: Map<string, MmrRating>) {
  return [...ratings].map(([ref, r]) => ({ ref, score: r.score, games: r.games, wins: r.wins }))
    .sort((a, b) => b.score - a.score || b.games - a.games || (a.ref < b.ref ? -1 : 1));
}

export function ladderCuts(ranked: readonly { score: number }[]): MmrApex | undefined {
  if (!ranked.length) return undefined;
  return {
    challenger: ranked[Math.min(CHALLENGER_SIZE, ranked.length) - 1].score,
    grandmaster: ranked[Math.min(GRANDMASTER_SIZE, ranked.length) - 1].score,
  };
}

export function challengerRows(
  ranked: readonly { ref: string; score: number; games: number; wins: number }[],
  labels: Map<string, string>,
  icons?: ReadonlyMap<string, number>,
): ChallengerRow[] {
  return ranked.slice(0, CHALLENGER_SIZE).map((row, i) => {
    const id = labels.get(row.ref);
    const icon = icons?.get(row.ref);
    return {
      rank: i + 1, score: row.score, games: row.games, wins: row.wins,
      ...(id && { id }),
      ...(icon != null ? { icon } : {}),
    };
  });
}
