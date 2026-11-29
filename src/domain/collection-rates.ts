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

export interface CollectionRates {
  patch: string;
  games: number;
  champions: ChampionRate[];
  augments: AugmentRate[];
  championAugments: ChampionAugmentRate[];
}
