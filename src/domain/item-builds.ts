import { isCoreBagItem } from "./core-items";
import { classifyBuilds } from "./build-directions";

export const ITEM_BUILD_MIN_ITEMS = 2;

export function normalizeItemBag(ids: readonly number[]): number[] {
  const seen = new Set<number>();
  const items: number[] = [];
  for (const id of ids) {
    if (!isCoreBagItem(id) || seen.has(id)) continue;
    seen.add(id);
    items.push(id);
  }
  return items;
}

export function clusterItemBuilds(bags: number[][]) {
  return classifyBuilds(bags.map(items => ({ items, n: 1 })));
}

export const clusterItemBuildGroups = classifyBuilds;

export function championBuildRows(bagsByChampion: Map<number, number[][]>) {
  return [...bagsByChampion].flatMap(([champion, bags]) =>
    clusterItemBuilds(bags).map(build => ({ champion, ...build })));
}
