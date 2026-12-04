import { isPersonalSkillAugment, type AugmentStat } from "../domain/augment";
import type { ChampionStat } from "../domain/champion";
import type { CollectionRates } from "../domain/collection-rates";

export interface CatalogIdentity {
  champions: ChampionStat[];
  augments: AugmentStat[];
}

export function mergeIdentity(
  catalog: CatalogIdentity | null,
  cached: CatalogIdentity | null,
  rates: CollectionRates,
): CatalogIdentity | null {
  const champNames = indexChampions(catalog?.champions);
  const champCache = indexChampions(cached?.champions);
  const augNames = indexAugments(catalog?.augments);
  const augCache = indexAugments(cached?.augments);
  const championIds = new Set([
    ...rates.champions.map((row) => row.champion),
    ...rates.championAugments.map((row) => row.champion),
  ]);
  const augmentIds = new Set([
    ...rates.augments.map((row) => row.augment),
    ...rates.championAugments.map((row) => row.augment),
  ]);
  const champions = [...championIds].map((id) => namedChampion(id, champNames.get(id), champCache.get(id)));
  const augments = [...augmentIds]
    .map((id) => namedAugment(id, augNames.get(id), augCache.get(id)))
    .filter((row) => !isPersonalSkillAugment(row));
  if (!champions.length) return null;
  return { champions, augments };
}

function namedChampion(id: number, catalog: ChampionStat | undefined, cached: ChampionStat | undefined): ChampionStat {
  if (catalog && cached) {
    return {
      ...cached,
      key: catalog.key || cached.key,
      names: catalog.names,
      title: catalog.title || cached.title,
      iconUrl: catalog.iconUrl ?? cached.iconUrl,
    };
  }
  return catalog ?? cached ?? stubChampion(id);
}

function namedAugment(id: number, catalog: AugmentStat | undefined, cached: AugmentStat | undefined): AugmentStat {
  if (catalog && cached) {
    return {
      ...cached,
      id: catalog.id || cached.id,
      names: catalog.names,
      rarity: catalog.rarity !== "unknown" ? catalog.rarity : cached.rarity,
      iconUrl: catalog.iconUrl ?? cached.iconUrl,
    };
  }
  return catalog ?? cached ?? stubAugment(id);
}

function indexChampions(rows: ChampionStat[] | undefined): Map<number, ChampionStat> {
  return new Map((rows ?? []).map((row) => [row.id, row]));
}

function indexAugments(rows: AugmentStat[] | undefined): Map<number, AugmentStat> {
  return new Map((rows ?? []).flatMap((row) => (row.numericId ? [[row.numericId, row] as const] : [])));
}

function stubChampion(id: number): ChampionStat {
  return {
    id,
    key: String(id),
    names: { ko: `#${id}`, en: `#${id}` },
    title: "",
    iconUrl: null,
    grade: "B",
    pickRate: null,
    winRate: null,
  };
}

function stubAugment(id: number): AugmentStat {
  return {
    id: String(id),
    numericId: id,
    names: { ko: `#${id}`, en: `#${id}` },
    rarity: "unknown",
    grade: "B",
    pickRate: null,
    winRate: null,
    sample: null,
  };
}
