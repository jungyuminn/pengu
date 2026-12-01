import { PullPublishedStats } from "../../application/pull-published-stats";
import type { ChampionDetailCache, SettingsStore, StatsCache } from "../../application/ports";
import { HttpPublishedStats } from "../../infrastructure/collection/published-stats-http";

export class PreferRemoteStats {
  constructor(
    private readonly settings: SettingsStore,
    private readonly local: { execute(): Promise<void> },
    private readonly stats: StatsCache,
    private readonly details: ChampionDetailCache,
    private readonly after: () => void = () => undefined,
    private readonly fallbackUrl?: string,
  ) {}

  async execute(): Promise<void> {
    const { statsUrl, statsToken } = await this.settings.read();
    const url = (statsUrl || this.fallbackUrl)?.replace(/\/$/, "");
    if (url) {
      await new PullPublishedStats(
        new HttpPublishedStats(url, statsToken ?? ""),
        this.stats,
        this.details,
      ).execute();
      this.after();
      return;
    }
    await this.local.execute();
  }
}
