import { compareGradeThenWinRate } from "../domain/augment-place";
import { championSearchText } from "../domain/champion-search";
import { GRADES, type Grade } from "../domain/grade";
import type { ChampionStat } from "../domain/champion";

export interface ChampionTierItem extends ChampionStat {
  searchText: string;
}

export interface ChampionTierGroup {
  grade: Grade;
  champions: ChampionTierItem[];
}

export function championIdsByGrade(champions: ChampionStat[]): number[] {
  return championTiers(champions).flatMap((group) => group.champions.map((item) => item.id));
}

export function championTiers(champions: ChampionStat[]): ChampionTierGroup[] {
  return GRADES.map((grade) => {
    const items = champions
      .filter((item) => item.grade === grade)
      .map((item) => ({ ...item, searchText: championSearchText(item) }));
    if (items.some((item) => item.score != null)) items.sort(compareGradeThenWinRate);
    return { grade, champions: items };
  }).filter((group) => group.champions.length > 0);
}
