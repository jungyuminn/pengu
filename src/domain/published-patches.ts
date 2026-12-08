import { comparePatches } from "./collection-match";
import { mayhemSeason, type MayhemSeason } from "./mayhem-seasons";

export interface PatchListing {
  patch: string;
  games: number;
}

export interface PublishedPatch {
  patch: string;
  season: MayhemSeason;
  games: number;
}

export interface PublishedPatchIndex {
  current: string;
  patches: PublishedPatch[];
}

export function patchListings(rows: unknown): PatchListing[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const patch = "patch" in row ? row.patch : null;
    const games = "games" in row ? Number(row.games) : Number.NaN;
    if (typeof patch !== "string" || !patch || !Number.isFinite(games) || games <= 0) return [];
    return [{ patch, games }];
  });
}

export function publishedPatchIndex(current: string, listings: readonly PatchListing[]): PublishedPatchIndex {
  const patches = listings
    .flatMap((row) => {
      const season = mayhemSeason(row.patch);
      return season == null ? [] : [{ patch: row.patch, season, games: row.games }];
    })
    .sort((left, right) => comparePatches(right.patch, left.patch) || right.games - left.games);
  if (current && !patches.some((row) => row.patch === current)) {
    const season = mayhemSeason(current);
    if (season != null) {
      const games = listings.find((row) => row.patch === current)?.games ?? 0;
      patches.unshift({ patch: current, season, games });
    }
  }
  return { current, patches };
}
