import { spellSlotIds } from "../domain/summoner-spell";
import type { ChampSelectSpells } from "./ports";

export interface ChampionSpellPairSource {
  pairFor(championId: number): Promise<[number, number] | null>;
}

export interface ChampSelectSpellWriter {
  setSpells(spell1Id: number, spell2Id: number): Promise<boolean>;
}

const RETRY_MS = 400;

export class ApplyChampionSelectSpells implements ChampSelectSpells {
  private applied: { championId: number; spell1Id: number; spell2Id: number } | null = null;
  private lastAttemptId: number | null = null;
  private nextTry = 0;

  constructor(
    private readonly source: ChampionSpellPairSource,
    private readonly writer: ChampSelectSpellWriter,
  ) {}

  reset(): void {
    this.applied = null;
    this.lastAttemptId = null;
    this.nextTry = 0;
  }

  async apply(championId: number | null): Promise<void> {
    if (!championId) return;
    const pair = await this.source.pairFor(championId);
    if (!pair) return;
    const [spell1Id, spell2Id] = spellSlotIds(pair);
    if (
      this.applied?.championId === championId
      && this.applied.spell1Id === spell1Id
      && this.applied.spell2Id === spell2Id
    ) return;
    if (this.lastAttemptId === championId && Date.now() < this.nextTry) return;
    this.lastAttemptId = championId;
    this.nextTry = Date.now() + RETRY_MS;
    if (await this.writer.setSpells(spell1Id, spell2Id)) {
      this.applied = { championId, spell1Id, spell2Id };
    }
  }
}
