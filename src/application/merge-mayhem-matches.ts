import {
  MAYHEM_MATCH_CAP,
  MAYHEM_RECORD_CAP,
  richerMayhemMatch,
  type MayhemMatch,
  type MayhemResult,
} from "../domain/mayhem";

export function mergeMayhemMatches(
  stored: MayhemMatch[],
  incoming: MayhemMatch[],
  cap = MAYHEM_MATCH_CAP,
): MayhemMatch[] {
  const byId = new Map<number, MayhemMatch>();
  for (const row of stored) {
    if (row.gameId > 0) byId.set(row.gameId, row);
  }
  for (const row of incoming) {
    if (row.gameId <= 0) continue;
    const previous = byId.get(row.gameId);
    byId.set(row.gameId, previous ? richerMayhemMatch(previous, row) : row);
  }
  return [...byId.values()].sort((left, right) => right.playedAt - left.playedAt).slice(0, cap);
}

export function mergeMayhemRecord(
  stored: MayhemResult[],
  incoming: MayhemResult[],
  cap = MAYHEM_RECORD_CAP,
): MayhemResult[] {
  const byId = new Map<number, MayhemResult>();
  for (const row of stored) {
    if (row.gameId > 0) byId.set(row.gameId, row);
  }
  for (const row of incoming) {
    if (row.gameId <= 0) continue;
    const previous = byId.get(row.gameId);
    byId.set(row.gameId, previous ? richerResult(previous, row) : row);
  }
  return [...byId.values()].sort((left, right) => right.gameId - left.gameId).slice(0, cap);
}

export function recordFromMatches(matches: MayhemMatch[]): MayhemResult[] {
  return matches.flatMap((row) =>
    row.gameId > 0 ? [{ gameId: row.gameId, win: row.win, patch: row.patch ?? null }] : [],
  );
}

function richerResult(left: MayhemResult, right: MayhemResult): MayhemResult {
  return {
    gameId: right.gameId,
    win: right.win,
    patch: right.patch || left.patch,
  };
}
