import { isPersonalSkillAugment, type AugmentStat, type StatsSnapshot } from "../domain/augment";
import type { ChampionAugmentRow, ChampionDetail, ChampionItemBuild, NamedIcon } from "../domain/champion-detail";
import type { ChampionStat } from "../domain/champion";
import type { ChampionBuildRate, CollectionRates } from "../domain/collection-rates";
import { compareGradeThenScore } from "../domain/augment-place";
import type { Grade } from "../domain/grade";
import { rawScore, scoredGrades, scoredGradesByGroups } from "../domain/grade-score";
import { topCoreItems } from "../domain/core-items";
import { orderSummonerSpells, topSpellPair } from "../domain/summoner-spell";
import { mapBuildItems } from "./map-build-items";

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
  const championScored = scoredGrades(identity.champions.map((row) => row.id), championWins, championGames);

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
  const listedAugments = identity.augments.filter((row) => !isPersonalSkillAugment(row));
  const augmentScored = scoredGradesByGroups(
    rarityGroups(listedAugments.map((row) => ({ id: row.numericId, rarity: row.rarity }))),
    augmentWins,
    augmentHolders,
    augmentMatches,
  );

  return {
    patch: rates.patch,
    source: "local",
    syncedAt,
    attribution: "로컬 수집",
    games: rates.games,
    augments: listedAugments.map((row) => overlayAugment(row, rates.games, augmentRate, augmentHolders, augmentScored)),
    champions: identity.champions.map((row) => overlayChampion(row, rates.games, championRate, championGames, championScored)),
  };
}

export function applyLocalChampionDetail(
  detail: ChampionDetail,
  rates: CollectionRates,
  snapshot: StatsSnapshot,
  skillOrders: ReadonlyMap<number, string> = new Map(),
): ChampionDetail {
  const champ = snapshot.champions.find((row) => row.id === detail.id);
  const appearances = rates.champions.find((row) => row.champion === detail.id)?.appearances ?? 0;
  const local = rates.championAugments.filter(
    (row) => row.champion === detail.id && row.holders > 0 && !isPersonalSkillAugment({ numericId: row.augment }),
  );
  const catalog = new Map(snapshot.augments.flatMap((row) => (row.numericId ? [[row.numericId, row] as const] : [])));
  const skins = new Map(detail.augments.flatMap((row) => (row.id ? [[row.id, row] as const] : [])));
  const rows = local.map((row) => collectedChampionAugment(row.augment, catalog.get(row.augment), skins.get(row.augment)));
  const winRates = new Map(local.map((row) => [row.augment, ratePercent(row.wins, row.holders) ?? 0]));
  const wins = new Map(local.map((row) => [row.augment, row.wins]));
  const holders = new Map(local.map((row) => [row.augment, row.holders]));
  const matches = new Map(local.map((row) => [row.augment, row.matches]));
  const scored = scoredGradesByGroups(rarityGroups(rows), wins, holders, matches);
  const cores = localCoreItems(rates, detail.id, champ?.winRate);

  return {
    ...detail,
    grade: champ?.grade ?? "C",
    pickRate: champ?.pickRate ?? null,
    winRate: champ?.winRate ?? null,
    sample: appearances > 0 ? appearances : null,
    score: champ?.score ?? null,
    patch: snapshot.patch,
    augments: rows.map((row) => overlayChampionAugment(row, appearances, winRates, holders, scored)).sort(compareGradeThenScore),
    summoners: localSummoners(rates, detail.id),
    coreItems: cores.items,
    itemBuilds: cores.builds,
    startingItems: [],
    skillOrder: skillOrders.get(detail.id)?.trim() || "",
    trios: [],
  };
}

function localCoreItems(rates: CollectionRates, champion: number, championWinRate?: number | null): { items: NamedIcon[]; builds: ChampionItemBuild[] } {
  const rows = rankChampionBuilds(
    (rates.championBuilds ?? []).filter((row) => row.champion === champion && (row.items.length || row.winRate != null)),
    championWinRate,
  );
  const builds = rows.map((row) => ({
    id: row.signature,
    ...mapBuildItems(row, asItemIcons),
    ...(row.label && { label: row.label }),
    ...(row.eligible != null && { eligible: row.eligible }),
    ...(row.pickRate != null && { pickRate: row.pickRate }),
    ...(row.winRate != null && { winRate: row.winRate }),
    sample: row.holders,
  }));
  if (builds.length) return { items: builds.find(b => b.items.length)?.items ?? [], builds };
  if (rates.championBuilds !== undefined) return { items: [], builds: [] };
  const fallback = asItemIcons(topCoreItems(rates.championItems ?? [], champion));
  if (!fallback.length) return { items: [], builds: [] };
  return { items: fallback, builds: [{ id: fallback[0]!.id ?? 0, items: fallback, sample: 0 }] };
}

function rankChampionBuilds(rows: ChampionBuildRate[], championWinRate?: number | null): ChampionBuildRate[] {
  const ranked = rows.filter((row) => row.winRate != null && row.holders > 0);
  if (ranked.length === rows.length && ranked.length > 1) {
    const mean = championWinRate != null && Number.isFinite(championWinRate)
      ? championWinRate / 100
      : ranked.reduce((sum, row) => sum + row.winRate! / 100, 0) / ranked.length;
    const extra = (row: ChampionBuildRate) =>
      rawScore((row.winRate! / 100) * row.holders, row.holders, mean);
    return [...rows].sort((left, right) => {
      const leftExtra = extra(left);
      const rightExtra = extra(right);
      const leftUp = leftExtra > 0;
      const rightUp = rightExtra > 0;
      if (leftUp !== rightUp) return leftUp ? -1 : 1;
      if (leftUp) {
        const diff = rightExtra - leftExtra;
        if (diff !== 0) return diff;
      }
      return right.holders - left.holders || left.signature - right.signature;
    });
  }
  return [...rows].sort((left, right) => right.holders - left.holders || left.signature - right.signature);
}

function asItemIcons(ids: number[]): NamedIcon[] {
  return ids.map((id) => ({ id, name: "", iconUrl: null }));
}

function localSummoners(rates: CollectionRates, champion: number): NamedIcon[] {
  const pair = topSpellPair(rates.championSpells ?? [], champion);
  if (!pair) return [];
  return orderSummonerSpells(pair.map((id) => ({ id, name: "", iconUrl: null })));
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
    sample: n > 0 ? n : null,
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

function collectedChampionAugment(
  id: number,
  catalog: AugmentStat | undefined,
  skin: ChampionAugmentRow | undefined,
): ChampionAugmentRow {
  return {
    id,
    name: catalog?.names.ko || catalog?.names.en || skin?.name || `#${id}`,
    grade: "C",
    rarity: catalog?.rarity ?? skin?.rarity ?? "unknown",
    pickRate: null,
    winRate: null,
    iconUrl: catalog?.iconUrl ?? skin?.iconUrl ?? null,
    description: skin?.description ?? null,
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

function rarityGroups(rows: Array<{ id: number | null; rarity: string }>): number[][] {
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    if (row.id == null) continue;
    const ids = groups.get(row.rarity) ?? [];
    ids.push(row.id);
    groups.set(row.rarity, ids);
  }
  return [...groups.values()];
}
