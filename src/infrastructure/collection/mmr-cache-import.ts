import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { accountRef } from "./lcu-sample";
import { prepareMmrAliasWriter } from "./mmr-aliases";

// Old collection DBs retained account hashes, but not names. Recover only aliases
// observed in Pengu's own saved history and verified against a stored KR match.
export function importCachedMmrAliases(db: DatabaseSync, folder: string): number {
  const write = prepareMmrAliasWriter(db);
  let added = 0;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json") || entry.name === "active.json") continue;
    const data = JSON.parse(readFileSync(join(folder, entry.name), "utf8"));
    if (!Array.isArray(data?.matches)) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const game of data.matches) {
        for (const player of [data, ...(Array.isArray(game?.players) ? game.players : [])]) {
          if (typeof player?.puuid !== "string" || !player.puuid.trim()) continue;
          if (write(accountRef(player.puuid.trim()), player.gameName, player.tagLine, game.gameId)) added++;
        }
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return added;
}
