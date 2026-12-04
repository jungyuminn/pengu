import type { ChampionStat } from "../domain/champion";
import type { ChampionDetail } from "../domain/champion-detail";

export function championDetailSkeleton(champ: ChampionStat, patch: string): ChampionDetail {
  return {
    id: champ.id,
    name: champ.names.ko || champ.names.en,
    title: champ.title,
    key: champ.key,
    iconUrl: champ.iconUrl,
    roles: [],
    grade: champ.grade,
    pickRate: champ.pickRate,
    winRate: champ.winRate,
    sample: champ.sample ?? null,
    score: champ.score ?? null,
    patch,
    augments: [],
    coreItems: [],
    startingItems: [],
    summoners: [],
    skillOrder: "",
    trios: [],
  };
}
