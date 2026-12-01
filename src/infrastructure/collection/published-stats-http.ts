import type { ChampionDetail } from "../../domain/champion-detail";
import type { StatsSnapshot } from "../../domain/augment";
import type { CachedChampionDetail } from "../../application/ports";
import type { PublishedStatsSource } from "../../application/pull-published-stats";

export class HttpPublishedStats implements PublishedStatsSource {
  private details: Promise<Record<string, CachedChampionDetail | ChampionDetail>> | undefined;

  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  stats(): Promise<StatsSnapshot> {
    return this.get("/stats.json") as Promise<StatsSnapshot>;
  }

  async champion(id: number): Promise<CachedChampionDetail | ChampionDetail> {
    const bundle = await (this.details ??= this.loadDetails());
    const row = bundle[id] ?? bundle[String(id)];
    if (!row) throw new Error(`배포 통계 ${id}`);
    return row;
  }

  private loadDetails(): Promise<Record<string, CachedChampionDetail | ChampionDetail>> {
    return this.get("/champions.json", 60_000) as Promise<Record<string, CachedChampionDetail | ChampionDetail>>;
  }

  private async get(pathname: string, timeoutMs = 15_000): Promise<unknown> {
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const response = await fetch(`${this.url}${pathname}`, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`배포 통계 ${response.status}`);
    return response.json();
  }
}
