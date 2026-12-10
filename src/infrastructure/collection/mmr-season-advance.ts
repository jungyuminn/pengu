import type { DatabaseSync } from "node:sqlite";
import type { MmrSkill } from "../../domain/mayhem-mmr";
import type { MayhemSeason } from "../../domain/mayhem-seasons";
import type { MmrCheckpoint } from "./mmr-checkpoint";
import { applySeasonMmr } from "./sqlite-mmr";

function seasonLabel(season: MayhemSeason): string {
  return season === 0 ? "프리시즌" : `시즌${season}`;
}

export type SeasonAdvance =
  | { season: MayhemSeason; mode: "rebuild"; skills: Map<string, MmrSkill>; applied: number }
  | { season: MayhemSeason; mode: "incremental"; touched: Map<string, MmrSkill>; applied: number }
  | { season: MayhemSeason; mode: "reuse"; applied: 0 };

export function advanceMmrSeason(
  db: DatabaseSync,
  checkpoint: MmrCheckpoint,
  season: MayhemSeason,
  now: number,
  rebuildAfterMs: number,
  canonical: ReadonlyMap<string, string>,
  log: (msg: string) => void,
): SeasonAdvance {
  const meta = checkpoint.meta(season);
  const rebuild = !meta || now - meta.rebuiltAt >= rebuildAfterMs;
  const label = seasonLabel(season);
  if (rebuild) {
    log(`${label} 전적 계산 중`);
    const skills = new Map<string, MmrSkill>();
    const { lastGameId, applied } = applySeasonMmr(db, season, skills, 0, canonical);
    checkpoint.replaceSeason(season, skills, lastGameId, now);
    return { season, mode: "rebuild", skills, applied };
  }
  const touched = new Map<string, MmrSkill>();
  const { lastGameId, applied } = applySeasonMmr(
    db, season, touched, meta.lastGameId, canonical, refs => checkpoint.readSkills(season, refs),
  );
  if (lastGameId !== meta.lastGameId) checkpoint.upsertSkills(season, touched, lastGameId);
  if (!applied) {
    log(`${label} 기존 점수 유지`);
    return { season, mode: "reuse", applied: 0 };
  }
  log(`${label} 새 경기 ${applied}판 반영`);
  return { season, mode: "incremental", touched, applied };
}
