import { t } from "./copy.js";
import { patchLabel } from "./format.js";

export const STATS_ORIGIN = "https://pengu-stats.pages.dev";
export const PATCHES_URL = `${STATS_ORIGIN}/patches.json`;

export type SitePatchSeason = 0 | 1 | 2 | 3;

export interface SitePatch {
  patch: string;
  season: SitePatchSeason;
  games: number;
}

export interface SitePatchIndex {
  current: string;
  patches: SitePatch[];
}

export interface SitePatchGroup {
  season: SitePatchSeason;
  patches: SitePatch[];
}

export function seasonOf(patch: string): SitePatchSeason | null {
  const match = /^(\d+)\.(\d+)(?:\.\d+)*$/.exec(patch);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const year = major < 20 ? major + 10 : major;
  if (minor < 1 || year < 25 || (year === 25 && minor < 21)) return null;
  if (year === 25 || (year === 26 && minor < 3)) return 0;
  if (year === 26 && minor < 12) return 1;
  if (year === 26 && minor < 21) return 2;
  return 3;
}

export function indexFromPatch(patch: string, games: number | null | undefined): SitePatchIndex | null {
  const season = seasonOf(patch);
  if (season == null || !patch) return null;
  return { current: patch, patches: [{ patch, season, games: games ?? 0 }] };
}

function asSeason(value: unknown): SitePatchSeason | null {
  return value === 0 || value === 1 || value === 2 || value === 3 ? value : null;
}

export function parsePatchIndex(data: unknown): SitePatchIndex | null {
  if (!data || typeof data !== "object") return null;
  const value = data as { current?: unknown; patches?: unknown };
  if (typeof value.current !== "string" || !value.current || !Array.isArray(value.patches)) return null;
  const patches = value.patches.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { patch?: unknown; season?: unknown; games?: unknown };
    if (typeof item.patch !== "string" || !item.patch) return [];
    const season = asSeason(item.season);
    if (season == null) return [];
    const games = typeof item.games === "number" && Number.isFinite(item.games) ? item.games : 0;
    return [{ patch: item.patch, season, games }];
  });
  return { current: value.current, patches };
}

export function groupPatchesBySeason(patches: readonly SitePatch[]): SitePatchGroup[] {
  const groups: SitePatchGroup[] = [];
  for (const row of patches) {
    const last = groups[groups.length - 1];
    if (last && last.season === row.season) last.patches.push(row);
    else groups.push({ season: row.season, patches: [row] });
  }
  return groups;
}

export function patchPickLabel(season: SitePatchSeason, patch: string): string {
  const p = patchLabel(patch);
  return season === 0 ? t("patch.summary.pre", { p }) : t("patch.summary", { n: season, p });
}

const SEASON_COPY = ["patch.season.0", "patch.season.1", "patch.season.2", "patch.season.3"] as const;

export function seasonLabel(season: SitePatchSeason): string {
  return t(SEASON_COPY[season]);
}

export function patchStatsUrl(patch: string, current: string): string {
  return patch === current ? `${STATS_ORIGIN}/stats.json` : `${STATS_ORIGIN}/p/${encodeURIComponent(patch)}/stats.json`;
}

export function patchDetailsUrl(patch: string, current: string): string {
  return patch === current ? `${STATS_ORIGIN}/champions.json` : `${STATS_ORIGIN}/p/${encodeURIComponent(patch)}/champions.json`;
}

export async function loadPatchIndex(): Promise<SitePatchIndex | null> {
  try {
    const response = await fetch(PATCHES_URL);
    if (!response.ok) return null;
    return parsePatchIndex(await response.json());
  } catch {
    return null;
  }
}
