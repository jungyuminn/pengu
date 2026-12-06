import path from "path";
import { crawlGqMatches } from "../application/crawl-ggq-matches";
import { repeatAfter } from "../application/repeat-after";
import { writeTimings } from "../infrastructure/collection/collect-timings";
import { HubMatchRelay } from "../infrastructure/collection/hub-client";
import type { HubConfig } from "../infrastructure/collection/hub-config";
import type { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";

export async function runGqCollector(
  store: SqliteCollectionStore,
  dbFile: string,
  hub: HubConfig | null,
  signal: AbortSignal,
): Promise<void> {
  store.releaseGqClaims();
  const relay = hub?.url && !hub.listen
    ? new HubMatchRelay(hub.url, hub.token, path.join(path.dirname(dbFile), "hub-outbox-ggq.jsonl"))
    : null;
  repeatAfter(15_000, async () => {
    writeTimings(path.join(path.dirname(dbFile), "timings-ggq.json"));
  }, signal);
  await crawlGqMatches(store, () => signal.aborted, {
    onSaved: relay ? sample => relay.enqueue(sample) : undefined,
  });
}
