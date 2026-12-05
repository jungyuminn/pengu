export interface ChampionRate {
  champion: number;
  appearances: number;
  wins: number;
}

export interface AugmentRate {
  augment: number;
  holders: number;
  wins: number;
  matches: number;
}

export interface ChampionAugmentRate {
  champion: number;
  augment: number;
  holders: number;
  wins: number;
  matches: number;
}

export interface ChampionSpellRate {
  champion: number;
  spellA: number;
  spellB: number;
  holders: number;
}

export interface ChampionItemRate {
  champion: number;
  item: number;
  holders: number;
}

export interface ChampionBuildRate {
  champion: number;
  signature: number;
  items: number[];
  holders: number;
  label?: string;
  options?: number[];
  armorOptions?: number[];
  mrOptions?: number[];
  eligible?: number;
  pickRate?: number;
  winRate?: number;
}

export interface CollectionRates {
  patch: string;
  games: number;
  champions: ChampionRate[];
  augments: AugmentRate[];
  championAugments: ChampionAugmentRate[];
  championSpells?: ChampionSpellRate[];
  championItems?: ChampionItemRate[];
  championBuilds?: ChampionBuildRate[];
}
