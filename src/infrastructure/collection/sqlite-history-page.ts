import type { DatabaseSync } from "node:sqlite";
import type { HistoryPage } from "../../application/collect-matches";
import { comparePatches, newestPatch } from "../../domain/collection-match";

export const SAVED_MATCH_SQL = "SELECT 1 FROM matches WHERE platform=? AND game_id=?";

// Called inside the job completion transaction. Prepare once per page; do not
// cache hits across commits (another source may insert the same match).
export function queueListedGames(
  db: DatabaseSync, platform: string, page: HistoryPage, latest: string | null,
  enqueue: (id: number) => boolean,
) {
  const saved = db.prepare(SAVED_MATCH_SQL);
  const floor = newestPatch([latest, ...Object.values(page.patches ?? {})]);
  let repeated = 0, fresh = 0, live = 0;
  for (const id of page.gameIds) {
    const patch = page.patches?.[id];
    if (floor && patch && comparePatches(patch, floor) < 0) continue;
    if (patch) live++;
    if (saved.get(platform, id) || !enqueue(id)) repeated++;
    else fresh++;
  }
  return { repeated, fresh, live };
}
