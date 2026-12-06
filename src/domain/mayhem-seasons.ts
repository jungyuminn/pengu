// The collector stores client patch numbers (16.21 == Riot patch 26.21).
// Launch games predate the first progression set. Keep them as a separate archive.
export const MAYHEM_SEASONS = [0, 1, 2, 3] as const;
export type MayhemSeason = typeof MAYHEM_SEASONS[number];
export const CURRENT_MAYHEM_SEASON: MayhemSeason = 3;

export function mayhemSeason(patch: string): MayhemSeason | null {
  const m = /^(\d+)\.(\d+)(?:\.\d+)*$/.exec(patch);
  if (!m) return null;
  const major = Number(m[1]), minor = Number(m[2]);
  const year = major < 20 ? major + 10 : major;
  if (minor < 1 || year < 25 || (year === 25 && minor < 21)) return null;
  if (year === 25 || (year === 26 && minor < 3)) return 0;
  if (year === 26 && minor < 12) return 1;
  if (year === 26 && minor < 21) return 2;
  return 3;
}
