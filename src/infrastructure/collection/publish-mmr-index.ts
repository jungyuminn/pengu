import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { readMmrRatings } from "./sqlite-mmr";
import { CURRENT_MAYHEM_SEASON, MAYHEM_SEASONS } from "../../domain/mayhem-seasons";
import { currentMmrNames, writeSeason } from "./mmr-season-files";

export function publishMmrIndex(db: DatabaseSync, output: string, log: (msg: string) => void = () => {},
  privateDir = join(output, "..", "mmr-private")) {
  const generation = randomUUID();
  const dir = join(output, "releases", generation);
  const pointer = output;
  const pending = join(pointer, `${generation}.tmp`);
  const privateFile = join(privateDir, `${generation}.sqlite`);
  mkdirSync(dir, { recursive: true });
  mkdirSync(pointer, { recursive: true });
  mkdirSync(privateDir, { recursive: true });
  const sqlite = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const privateDb = new sqlite.DatabaseSync(privateFile);
  let published = false;
  try {
    db.exec("BEGIN");
    const updatedAt = new Date().toISOString();
    const names = currentMmrNames(db);
    privateDb.exec(`PRAGMA cache_size=-32768;
      CREATE TABLE ratings(account_ref TEXT NOT NULL, season INTEGER NOT NULL, score INTEGER NOT NULL,
      games INTEGER NOT NULL, wins INTEGER NOT NULL, PRIMARY KEY(account_ref,season)) WITHOUT ROWID; BEGIN`);
    const indices = MAYHEM_SEASONS.map(season => {
      log(`${season === 0 ? "프리시즌" : `시즌${season}`} 전적 계산 중`);
      const ratings = readMmrRatings(db, season);
      const result = writeSeason(join(dir, `s${season}`), generation, season, updatedAt, ratings, names, privateDb);
      ratings.clear();
      log(`  경기 ${result.games}, 계정 ${result.ratedPlayers}, 닉네임 ${result.players}`);
      return result;
    });
    if (!indices.some(i => i.ratedPlayers)) throw new Error("레이팅을 계산할 전적이 없어 기존 배포를 유지합니다.");
    const index = indices.find(i => i.season === CURRENT_MAYHEM_SEASON)!;
    privateDb.exec("COMMIT");
    db.exec("COMMIT");
    writeFileSync(pending, JSON.stringify(index));
    // Building must not move the live resolver off the still-deployed generation.
    renameSync(pending, join(pointer, "staged.json"));
    published = true;
    return index;
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
    privateDb.close();
    if (!published) {
      rmSync(privateFile, { force: true });
      rmSync(dir, { recursive: true, force: true });
      rmSync(pending, { force: true });
    }
  }
}
