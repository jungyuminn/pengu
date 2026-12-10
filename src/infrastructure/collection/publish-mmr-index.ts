import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { freezeMmrRatings } from "../../domain/mayhem-mmr";
import { MMR_REBUILD_INTERVAL_MS } from "../../domain/mmr-rebuild-interval";
import { CURRENT_MAYHEM_SEASON, MAYHEM_SEASONS } from "../../domain/mayhem-seasons";
import { mmrAccountCanonicals } from "./mmr-account-links";
import { MmrCheckpoint } from "./mmr-checkpoint";
import { copyPrivateRatings, copySeasonRelease, patchSeasonRelease, retargetSeasonIndex } from "./mmr-generation-patch";
import { advanceMmrSeason, type SeasonAdvance } from "./mmr-season-advance";
import { currentMmrNames, writeSeason } from "./mmr-season-files";

function previousRelease(output: string, privateDir: string) {
  try {
    const staged = JSON.parse(readFileSync(join(output, "staged.json"), "utf8"));
    if (!/^[\w-]+$/.test(staged.generation)) return null;
    const dir = join(output, "releases", staged.generation);
    const privateFile = join(privateDir, `${staged.generation}.sqlite`);
    if (!existsSync(join(dir, "s3", "index.json")) || !existsSync(privateFile)) return null;
    return { generation: String(staged.generation), dir, privateFile };
  } catch {
    return null;
  }
}

export function publishMmrIndex(
  db: DatabaseSync,
  output: string,
  log: (msg: string) => void = () => {},
  privateDir = join(output, "..", "mmr-private"),
  options: { now?: number; rebuildAfterMs?: number } = {},
) {
  const generation = randomUUID();
  const dir = join(output, "releases", generation);
  const pointer = output;
  const pending = join(pointer, `${generation}.tmp`);
  const privateFile = join(privateDir, `${generation}.sqlite`);
  const now = options.now ?? Date.now();
  const rebuildAfterMs = options.rebuildAfterMs ?? MMR_REBUILD_INTERVAL_MS;
  mkdirSync(dir, { recursive: true });
  mkdirSync(pointer, { recursive: true });
  mkdirSync(privateDir, { recursive: true });
  const sqlite = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const checkpoint = new MmrCheckpoint(join(privateDir, "checkpoint.sqlite"), sqlite);
  let privateDb: DatabaseSync | undefined;
  let published = false;
  try {
    db.exec("BEGIN");
    checkpoint.begin();
    const names = currentMmrNames(db);
    const canonical = mmrAccountCanonicals(db);
    const advances = MAYHEM_SEASONS.map(season =>
      advanceMmrSeason(db, checkpoint, season, now, rebuildAfterMs, canonical, log),
    );
    if (!advances.some(row => row.mode !== "rebuild" || row.skills.size > 0)) {
      throw new Error("레이팅을 계산할 전적이 없어 기존 배포를 유지합니다.");
    }
    db.exec("COMMIT");
    const prev = previousRelease(output, privateDir);
    const rebuilds = advances.filter(row => row.mode === "rebuild");
    if (prev && rebuilds.length < advances.length) {
      copyPrivateRatings(prev.privateFile, privateFile);
      privateDb = new sqlite.DatabaseSync(privateFile);
      privateDb.exec("BEGIN");
      for (const row of rebuilds) {
        privateDb.prepare("DELETE FROM ratings WHERE season=?").run(row.season);
      }
    } else {
      privateDb = new sqlite.DatabaseSync(privateFile);
      privateDb.exec(`PRAGMA cache_size=-32768;
        CREATE TABLE ratings(account_ref TEXT NOT NULL, season INTEGER NOT NULL, score INTEGER NOT NULL,
        games INTEGER NOT NULL, wins INTEGER NOT NULL, PRIMARY KEY(account_ref,season)) WITHOUT ROWID; BEGIN`);
    }
    const updatedAt = new Date().toISOString();
    const indices = advances.map(row => writeAdvance(row, {
      dir, generation, updatedAt, names, privateDb: privateDb!, checkpoint, prevDir: prev?.dir, canonical, log,
    }));
    if (!indices.some(i => i.ratedPlayers)) throw new Error("레이팅을 계산할 전적이 없어 기존 배포를 유지합니다.");
    const index = indices.find(i => i.season === CURRENT_MAYHEM_SEASON)!;
    privateDb.exec("COMMIT");
    checkpoint.commit();
    writeFileSync(pending, JSON.stringify(index));
    renameSync(pending, join(pointer, "staged.json"));
    published = true;
    return index;
  } finally {
    checkpoint.rollback();
    checkpoint.close();
    if (db.isTransaction) db.exec("ROLLBACK");
    if (privateDb) {
      if (privateDb.isTransaction) privateDb.exec("ROLLBACK");
      privateDb.close();
    }
    if (!published) {
      rmSync(privateFile, { force: true });
      rmSync(dir, { recursive: true, force: true });
      rmSync(pending, { force: true });
    }
  }
}

function writeAdvance(
  row: SeasonAdvance,
  ctx: {
    dir: string;
    generation: string;
    updatedAt: string;
    names: ReturnType<typeof currentMmrNames>;
    privateDb: DatabaseSync;
    checkpoint: MmrCheckpoint;
    prevDir?: string;
    canonical: ReadonlyMap<string, string>;
    log: (msg: string) => void;
  },
) {
  const dest = join(ctx.dir, `s${row.season}`);
  if (row.mode !== "rebuild" && ctx.prevDir) {
    copySeasonRelease(join(ctx.prevDir, `s${row.season}`), dest);
    const result = row.mode === "incremental"
      ? patchSeasonRelease(
        dest, ctx.generation, row.season, ctx.updatedAt, ctx.names, ctx.privateDb, ctx.checkpoint,
        row.touched, row.applied, ctx.canonical,
      )
      : retargetSeasonIndex(dest, ctx.generation, ctx.updatedAt);
    ctx.log(`  경기 ${result.games}, 계정 ${result.ratedPlayers}, 닉네임 ${result.players}`);
    return result;
  }
  const skills = row.mode === "rebuild" ? row.skills : ctx.checkpoint.loadSkills(row.season);
  const ratings = freezeMmrRatings(skills);
  const result = writeSeason(
    dest, ctx.generation, row.season, ctx.updatedAt, ratings, ctx.names, ctx.privateDb, ctx.canonical,
  );
  ratings.clear();
  ctx.log(`  경기 ${result.games}, 계정 ${result.ratedPlayers}, 닉네임 ${result.players}`);
  return result;
}
