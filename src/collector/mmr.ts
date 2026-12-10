import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { importCachedMmrAliases } from "../infrastructure/collection/mmr-cache-import";
import { publishMmrIndex } from "../infrastructure/collection/publish-mmr-index";

const local = process.env.LOCALAPPDATA ?? homedir();
const file = process.argv[2] ?? join(local, "PenguCollector", "matches.sqlite");
if (!existsSync(file)) throw new Error("경기 DB가 없습니다: " + file);
const db = new DatabaseSync(file);
try {
  db.exec("PRAGMA busy_timeout=10000");
  const output = resolve(process.env.PENGU_MMR_DATA ?? join(local, "PenguCollector", "mmr-public"));
  const cache = join(process.env.APPDATA ?? homedir(), "Pengu", "mayhem");
  const checkpoint = join(output, "..", "mmr-private", "checkpoint.sqlite");
  if (existsSync(cache) && !existsSync(checkpoint)) importCachedMmrAliases(db, cache);
  db.exec("PRAGMA query_only=ON");
  const result = publishMmrIndex(db, output, console.log);
  console.log(`경기 ${result.games}판 · 점수 ${result.ratedPlayers}명 · Riot ID 연결 ${result.players}명`);
} finally {
  db.close();
}
