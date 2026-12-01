import type { HubConfig } from "../infrastructure/collection/hub-config";
import { serveCollectionHub } from "../infrastructure/collection/hub-server";
import type { MatchSample } from "../domain/collection-match";

export async function runHub(
  store: { addMatch(sample: MatchSample, patch: string): boolean },
  config: HubConfig,
  publishedDir: string,
  signal: AbortSignal,
): Promise<{ host: string; port: number }> {
  const bound = await serveCollectionHub({ store, config, publishedDir, signal });
  console.log(JSON.stringify({ listen: `${bound.host}:${bound.port}` }));
  await new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
  return bound;
}
