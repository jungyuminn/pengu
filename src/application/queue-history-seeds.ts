import { isScopePuuid } from "../domain/collection-scope";
import { parseRiotId, riotIdLabel } from "../domain/riot-id";
import type { AliasLookup } from "./manage-scope";

export type HistorySeedStatus = "queued" | "moved" | "in-flight" | "missing";

export interface HistorySeedStore {
  queueAccountHistory(puuid: string): "queued" | "moved" | "in-flight";
}

export async function queueHistorySeeds(
  store: HistorySeedStore,
  rawIds: string[],
  lookup: AliasLookup,
): Promise<{ results: Array<{ riotId: string; status: HistorySeedStatus }> }> {
  const results: Array<{ riotId: string; status: HistorySeedStatus }> = [];
  for (const raw of rawIds) {
    const requested = parseRiotId(raw);
    const found = await lookup.lookup(requested);
    if (!found || !isScopePuuid(found.puuid)) {
      results.push({ riotId: riotIdLabel(requested), status: "missing" });
      continue;
    }
    results.push({ riotId: riotIdLabel(found), status: store.queueAccountHistory(found.puuid) });
  }
  return { results };
}
