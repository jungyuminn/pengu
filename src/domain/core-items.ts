import { isBootItem } from "./boots";

export const CORE_ITEM_LIMIT = 6;

const SKIP_IDS = new Set([
  2003, 2010, 2031, 2033, 2052, 2055, 2138, 2139, 2140, 2420, 2421, 3340, 3363, 3364,
]);

export function isCoreBagItem(id: number): boolean {
  if (!Number.isFinite(id) || id <= 0 || SKIP_IDS.has(id)) return false;
  return !isBootItem({ id, name: "" });
}

export function topCoreItems(
  rows: Array<{ champion: number; item: number; holders: number }>,
  champion: number,
  limit = CORE_ITEM_LIMIT,
): number[] {
  return rows
    .filter((row) => row.champion === champion && row.holders > 0 && isCoreBagItem(row.item))
    .sort((left, right) => right.holders - left.holders || left.item - right.item)
    .slice(0, limit)
    .map((row) => row.item);
}
