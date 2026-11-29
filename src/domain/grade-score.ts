import { gradeFromScoreSigma, type Grade } from "./grade";

const BINOMIAL_VAR = 0.25;
export const MAX_SHRINKAGE_K = 1_000_000;

export function shrinkageK(wins: number[], games: number[]): number {
  const rates: number[] = [];
  let sampling = 0;
  for (let i = 0; i < wins.length; i++) {
    const n = games[i] ?? 0;
    if (!(n > 0)) continue;
    const p = (wins[i] ?? 0) / n;
    rates.push(p);
    sampling += (p * (1 - p)) / n;
  }
  if (rates.length < 2) return 0;
  const mean = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
  const sampleVar = rates.reduce((sum, rate) => sum + (rate - mean) ** 2, 0) / (rates.length - 1);
  const tau2 = sampleVar - sampling / rates.length;
  if (!(tau2 > 0)) return MAX_SHRINKAGE_K;
  return Math.min(MAX_SHRINKAGE_K, BINOMIAL_VAR / tau2);
}

export function adjustedWinRate(wins: number, games: number, tableMean: number, k: number): number {
  if (!(games > 0)) return tableMean;
  return (wins + k * tableMean) / (games + k);
}

export function rawScore(wins: number, games: number, tableMean: number, k: number): number {
  if (!(games > 0)) return 0;
  const adjusted = adjustedWinRate(wins, games, tableMean, k);
  return 50 + (adjusted - Math.sqrt(0.25 / games) - 0.5) * 100;
}

export function clusterTrials(trials: number, clusters: number | undefined): number {
  if (!(trials > 0)) return 0;
  if (clusters == null || !(clusters > 0)) return trials;
  return Math.min(trials, clusters);
}

export function rawScoresForTable(
  ids: number[],
  wins: Map<number, number>,
  trials: Map<number, number>,
  clusters?: Map<number, number>,
): Map<number, number> {
  const rows = [...new Set(ids)].filter((id) => (trials.get(id) ?? 0) > 0);
  const scores = new Map<number, number>();
  if (!rows.length) return scores;
  const rateOf = (id: number) => (wins.get(id) ?? 0) / trials.get(id)!;
  const nOf = (id: number) => clusterTrials(trials.get(id)!, clusters?.get(id));
  const k = shrinkageK(
    rows.map((id) => rateOf(id) * nOf(id)),
    rows.map((id) => nOf(id)),
  );
  const mean = rows.reduce((sum, id) => sum + rateOf(id), 0) / rows.length;
  for (const id of rows) {
    const n = nOf(id);
    scores.set(id, rawScore(rateOf(id) * n, n, mean, k));
  }
  return scores;
}

export function gradesFromRawScores(scores: Map<number, number>): Map<number, Grade> {
  const values = [...scores.values()];
  if (!values.length) return new Map();
  const mean = values.reduce((sum, score) => sum + score, 0) / values.length;
  if (values.length < 2) {
    return new Map([...scores.keys()].map((id) => [id, "B"]));
  }
  const sd = Math.sqrt(values.reduce((sum, score) => sum + (score - mean) ** 2, 0) / values.length);
  if (!(sd > 0)) {
    return new Map([...scores.keys()].map((id) => [id, "B"]));
  }
  return new Map([...scores].map(([id, score]) => [id, gradeFromScoreSigma((score - mean) / sd)]));
}

export function rankIdsByRawScore(
  ids: number[],
  wins: Map<number, number>,
  trials: Map<number, number>,
  clusters?: Map<number, number>,
): number[] {
  const scores = rawScoresForTable(ids, wins, trials, clusters);
  return [...scores.keys()].sort((left, right) => {
    const diff = (scores.get(right) ?? 0) - (scores.get(left) ?? 0);
    return diff !== 0 ? diff : left - right;
  });
}
