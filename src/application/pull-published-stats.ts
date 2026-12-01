import type { ChampionDetail } from "../domain/champion-detail";
import type { StatsSnapshot } from "../domain/augment";
import type { CachedChampionDetail, ChampionDetailCache, StatsCache } from "./ports";

export interface PublishedStatsSource {
  stats(): Promise<StatsSnapshot>;
  champion(id: number): Promise<CachedChampionDetail | ChampionDetail>;
}

export class PullPublishedStats {
  constructor(
    private readonly source: PublishedStatsSource,
    private readonly stats: StatsCache,
    private readonly details: ChampionDetailCache,
  ) {}

  async execute(): Promise<void> {
    const snapshot = await this.source.stats();
    if (!snapshot?.champions?.length) throw new Error("배포 통계를 받지 못했습니다.");
    await this.stats.write(snapshot);
    await Promise.all(snapshot.champions.map(async (row) => {
      const payload = await this.source.champion(row.id);
      const detail = "detail" in payload ? payload.detail : payload;
      await this.details.write(row.id, detail);
    }));
  }
}
