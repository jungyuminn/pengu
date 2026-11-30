import type { AugmentStat } from "../domain/augment";
import type { ChampionStat } from "../domain/champion";

export interface GameCatalog {
  champions(): Promise<ChampionStat[]>;
  augments(): Promise<AugmentStat[]>;
}

export async function loadGameCatalog(catalog: GameCatalog): Promise<{
  champions: ChampionStat[];
  augments: AugmentStat[];
}> {
  const [champions, augments] = await Promise.all([
    catalog.champions().catch(() => [] as ChampionStat[]),
    catalog.augments().catch(() => [] as AugmentStat[]),
  ]);
  return { champions, augments };
}
