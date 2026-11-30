import type { StatsSnapshot } from "../domain/augment";
import type { CollectionRates } from "../domain/collection-rates";
import { applyLocalChampionDetail, applyLocalRates } from "./apply-local-rates";
import { championDetailSkeleton } from "./champion-detail-skeleton";
import type { GameCatalog } from "./game-catalog";
import { loadGameCatalog } from "./game-catalog";
import { mergeIdentity } from "./merge-identity";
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
    private readonly catalog: GameCatalog | null = null,
    private readonly skillOrders: ReadonlyMap<number, string> = new Map(),
  ) {}

  async execute(patch?: string): Promise<StatsSnapshot> {
    const cached = await this.stats.read();
    const chosen = patch || this.rates.latestPatch();
    if (!chosen) throw new Error("수집한 경기가 없습니다.");
    const rates = this.rates.rates(chosen);
    if (rates.games <= 0) throw new Error(`${chosen} 패치 경기가 없습니다.`);
    const game = this.catalog ? await loadGameCatalog(this.catalog) : null;
    const identity = mergeIdentity(game, cached, rates);
    if (!identity) {
      throw new Error("챔피언 이름 목록을 만들지 못했습니다.");
    }
    const snapshot = applyLocalRates(
      {
        patch: chosen,
        source: "local",
        syncedAt: new Date().toISOString(),
        attribution: "로컬 수집",
        champions: identity.champions,
        augments: identity.augments,
      },
      rates,
      new Date().toISOString(),
    );
    await this.stats.write(snapshot);
    const listed = new Set(await this.details.list());
    const ids = [...new Set([...listed, ...snapshot.champions.map((row) => row.id)])];
    await Promise.all(ids.map((id) => this.writeDetail(id, rates, snapshot)));
    return snapshot;
  }

  private async writeDetail(id: number, rates: CollectionRates, snapshot: StatsSnapshot): Promise<void> {
    const cached: CachedChampionDetail | null = await this.details.read(id);
    const champ = snapshot.champions.find((row) => row.id === id);
    const base = cached?.detail ?? (champ ? championDetailSkeleton(champ, snapshot.patch) : null);
    if (!base) return;
    await this.details.write(id, applyLocalChampionDetail(base, rates, snapshot, this.skillOrders));
  }
}
