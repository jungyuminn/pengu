export const ARENA_QUEUE_ID = 1700;
export const ARENA_QUEUE_IDS = new Set([1700, 1710, 1740, 1750]);
export const ARENA_WIN_CAP = 200;
export const ARENA_SEEN_CAP = 500;
export const ARENA_MATCH_CAP = 100;
export const ARENA_CATCH_UP_PAGES = 5;

export interface ArenaWin {
  gameId: number;
  playedAt: number;
  championId: number;
}

export interface ArenaMatch {
  gameId: number;
  playedAt: number;
  championId: number;
  placement: number;
  kills: number;
  deaths: number;
  assists: number;
  augmentIds: number[];
}

export function hasArenaAugments(match: ArenaMatch | null | undefined): boolean {
  return Array.isArray(match?.augmentIds);
}

export interface ArenaProfile {
  puuid: string;
  gameName: string;
  tagLine: string;
  profileIconId?: number | null;
  wins: ArenaWin[];
  seen: number[];
  matches?: ArenaMatch[];
  sessionCatchUp?: boolean;
}

export function isArenaQueue(queueId: number | null | undefined, gameMode?: string | null): boolean {
  if (queueId != null && ARENA_QUEUE_IDS.has(Number(queueId))) return true;
  return String(gameMode ?? "").toUpperCase() === "CHERRY";
}

export function isArenaFirst(placement: number | null | undefined): boolean {
  return placement === 1;
}
