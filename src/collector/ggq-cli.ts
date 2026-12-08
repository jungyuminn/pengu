import path from "path";
import { crawlGqMatches } from "../application/crawl-ggq-matches";
import { repeatAfter } from "../application/repeat-after";
import { STATS_PUBLISH_INTERVAL_MS } from "../domain/stats-publish-interval";
import { writeTimings } from "../infrastructure/collection/collect-timings";
import { HubMatchRelay } from "../infrastructure/collection/hub-client";
import type { HubConfig } from "../infrastructure/collection/hub-config";
import type { SqliteCollectionStore } from "../infrastructure/collection/sqlite-store";
import { UploadPublishedStats } from "../infrastructure/collection/upload-published-stats";

export async function runGqCollector(
  store: SqliteCollectionStore,
  dbFile: string,
  hub: HubConfig | null,
  signal: AbortSignal,
  pengu?: string,
): Promise<void> {
  store.releaseGqClaims();
  const relay = hub?.url && !hub.listen
    ? new HubMatchRelay(hub.url, hub.token, path.join(path.dirname(dbFile), "hub-outbox-ggq.jsonl"))
    : null;
  const upload = new UploadPublishedStats(
    path.resolve(__dirname, "..", ".."),
    path.join(__dirname, "index.js"),
    { db: dbFile, pengu, readOnly: true },
  );
  const publish = async () => {
    await upload.execute();
    console.log("통계를 Cloudflare에 올렸습니다.");
  };
  const publishFailed = (error: unknown) => {
    console.error(error instanceof Error ? `통계 올리기에 실패했습니다. ${error.message}` : "통계 올리기에 실패했습니다.");
  };
  void publish().catch(publishFailed);
  repeatAfter(15_000, async () => {
    writeTimings(path.join(path.dirname(dbFile), "timings-ggq.json"));
  }, signal);
  repeatAfter(STATS_PUBLISH_INTERVAL_MS, publish, signal, publishFailed);
  await crawlGqMatches(store, () => signal.aborted, {
    onSaved: relay ? sample => relay.enqueue(sample) : undefined,
  });
}
