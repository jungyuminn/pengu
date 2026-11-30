import { gradeFromTopShare, type Grade } from "./grade";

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
  return adjustedWinRate(wins, games, tableMean, k) * 100;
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
  const entries = [...scores];
  if (!entries.length) return new Map();
  if (entries.length < 2) return new Map(entries.map(([id]) => [id, "B"]));
  const ordered = entries.sort((left, right) => right[1] - left[1] || left[0] - right[0]);
  if (ordered[0]![1] === ordered[ordered.length - 1]![1]) {
    return new Map(entries.map(([id]) => [id, "B"]));
  }
  const n = ordered.length;
  const grades = new Map<number, Grade>();
  let i = 0;
  while (i < n) {
    let j = i + 1;
    while (j < n && ordered[j]![1] === ordered[i]![1]) j += 1;
    const grade = gradeFromTopShare(i / n);
    for (let k = i; k < j; k++) grades.set(ordered[k]![0], grade);
    i = j;
  }
  return grades;
}

export function scoredGrades(
  ids: number[],
  wins: Map<number, number>,
  trials: Map<number, number>,
  clusters?: Map<number, number>,
): { grades: Map<number, Grade>; scores: Map<number, number> } {
  const scores = rawScoresForTable([...new Set(ids)], wins, trials, clusters);
  return { grades: gradesFromRawScores(scores), scores };
}

export function scoredGradesByGroups(
  groups: Iterable<number[]>,
  wins: Map<number, number>,
  trials: Map<number, number>,
  clusters?: Map<number, number>,
): { grades: Map<number, Grade>; scores: Map<number, number> } {
  const grades = new Map<number, Grade>();
  const scores = new Map<number, number>();
  for (const ids of groups) {
    const part = scoredGrades(ids, wins, trials, clusters);
    for (const [id, grade] of part.grades) grades.set(id, grade);
    for (const [id, score] of part.scores) scores.set(id, score);
  }
  return { grades, scores };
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
