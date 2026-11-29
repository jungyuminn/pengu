import type { StatsSnapshot } from "../domain/augment";
import type { CollectionRates } from "../domain/collection-rates";
import { applyLocalChampionDetail, applyLocalRates } from "./apply-local-rates";
import type { CachedChampionDetail, ChampionDetailCache, StatsCache } from "./ports";

export interface CollectionRateReader {
  latestPatch(): string | null;
  rates(patch: string): CollectionRates;
}

export interface ChampionDetailLibrary extends ChampionDetailCache {
  list(): Promise<number[]>;
}

export class PublishLocalStats {
  constructor(
    private readonly rates: CollectionRateReader,
    private readonly stats: StatsCache,
    private readonly details: ChampionDetailLibrary,
  ) {}

  async execute(patch?: string): Promise<StatsSnapshot> {
    const identity = await this.stats.read();
    if (!identity || identity.champions.length === 0) {
      throw new Error("Pengu 통계 캐시가 없습니다. 먼저 aramgg 동기화를 한 뒤 로컬로 바꾸세요.");
    }
    const chosen = patch || this.rates.latestPatch();
    if (!chosen) throw new Error("수집한 경기가 없습니다.");
    const rates = this.rates.rates(chosen);
    if (rates.games <= 0) throw new Error(`${chosen} 패치 경기가 없습니다.`);
    const snapshot = applyLocalRates(identity, rates, new Date().toISOString());
    await this.stats.write(snapshot);
    await Promise.all((await this.details.list()).map(async (id) => {
      const cached: CachedChampionDetail | null = await this.details.read(id);
      if (!cached) return;
      await this.details.write(id, applyLocalChampionDetail(cached.detail, rates, snapshot));
    }));
    return snapshot;
  }
}
