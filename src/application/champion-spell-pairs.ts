import type { ChampionDetail } from "../domain/champion-detail";
import { spellIdsFromSummoners } from "../domain/summoner-spell";
import type { ChampionSpellPairSource } from "./apply-champ-select-spells";

export class ChampionSpellPairs implements ChampionSpellPairSource {
  constructor(private readonly load: { execute(championId: number): Promise<ChampionDetail> }) {}

  async pairFor(championId: number): Promise<[number, number] | null> {
    try {
      return spellIdsFromSummoners((await this.load.execute(championId)).summoners);
    } catch {
      return null;
    }
  }
}
