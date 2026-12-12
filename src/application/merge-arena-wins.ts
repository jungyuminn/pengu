import { ARENA_MATCH_CAP, ARENA_SEEN_CAP, ARENA_WIN_CAP, type ArenaMatch, type ArenaWin } from "../domain/arena";

export function mergeArenaWins(
  stored: ArenaWin[],
  incoming: ArenaWin[],
  cap = ARENA_WIN_CAP,
): ArenaWin[] {
  const byId = new Map<number, ArenaWin>();
  for (const row of stored) {
    if (row.gameId > 0) byId.set(row.gameId, row);
  }
  for (const row of incoming) {
    if (row.gameId <= 0) continue;
    const previous = byId.get(row.gameId);
    byId.set(row.gameId, previous ? richerWin(previous, row) : row);
  }
  return [...byId.values()].sort((left, right) => right.playedAt - left.playedAt).slice(0, cap);
}

export function mergeArenaSeen(stored: number[], incoming: number[], cap = ARENA_SEEN_CAP): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const id of [...incoming, ...stored]) {
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= cap) break;
  }
  return out;
}

export function mergeArenaMatches(
  stored: ArenaMatch[],
  incoming: ArenaMatch[],
  cap = ARENA_MATCH_CAP,
): ArenaMatch[] {
  const byId = new Map<number, ArenaMatch>();
  for (const row of stored) {
    if (row.gameId > 0) byId.set(row.gameId, row);
  }
  for (const row of incoming) {
    if (row.gameId <= 0) continue;
    const previous = byId.get(row.gameId);
    byId.set(row.gameId, previous ? richerMatch(previous, row) : row);
  }
  return [...byId.values()].sort((left, right) => right.playedAt - left.playedAt).slice(0, cap);
}

function richerWin(left: ArenaWin, right: ArenaWin): ArenaWin {
  return {
    gameId: right.gameId,
    playedAt: right.playedAt || left.playedAt,
    championId: right.championId || left.championId,
  };
}

function richerMatch(left: ArenaMatch, right: ArenaMatch): ArenaMatch {
  return {
    gameId: right.gameId,
    playedAt: right.playedAt || left.playedAt,
    championId: right.championId || left.championId,
    placement: right.placement || left.placement,
    kills: right.kills,
    deaths: right.deaths,
    assists: right.assists,
    augmentIds: right.augmentIds.length ? right.augmentIds : left.augmentIds ?? [],
  };
}
