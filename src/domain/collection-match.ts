import { MAYHEM_QUEUE_ID } from "./mayhem";
import type { RiotId } from "./riot-id";

export const COLLECTION_PLATFORM = "KR";
export class InvalidSample extends Error {}

export interface SamplePlayer {
  participantId: number;
  teamId: number;
  championId: number;
  win: boolean;
  account: string | null;
  riotId?: RiotId;
  profileIconId?: number;
  augments: (number | null)[];
  items: (number | null)[];
  spells: (number | null)[];
}

export interface MatchSample {
  platform: string;
  gameId: number;
  version: string;
  queueId: number;
  mode: string;
  players: SamplePlayer[];
}

export function positiveId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function versionPatch(version: string | undefined): string | null {
  const patch = typeof version === "string" ? /^(\d+\.\d+)(?:\.\d+)*$/.exec(version) : null;
  return patch?.[1] ?? null;
}

export function comparePatches(left: string, right: string): number {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const delta = (a[i] ?? 0) - (b[i] ?? 0);
    if (delta) return delta;
  }
  return 0;
}

export function newestPatch(patches: Iterable<string | null | undefined>): string | null {
  let best: string | null = null;
  for (const patch of patches) {
    if (!patch) continue;
    if (!best || comparePatches(patch, best) > 0) best = patch;
  }
  return best;
}

export function samplePatch(game: MatchSample, expectedId: number): string {
  if (!positiveId(game.gameId) || game.gameId !== expectedId) throw new InvalidSample("game-id");
  if (game.platform !== COLLECTION_PLATFORM || game.queueId !== MAYHEM_QUEUE_ID || game.mode !== "KIWI") {
    throw new InvalidSample("region-or-mode");
  }
  const patch = versionPatch(game.version);
  if (!patch) throw new InvalidSample("game-version");
  if (game.players.length !== 10) throw new InvalidSample("player-count");
  const seen = new Set<number>();
  const teams = new Map<number, { wins: boolean; size: number }>();
  for (const p of game.players) {
    if (!positiveId(p.participantId) || seen.has(p.participantId) || !positiveId(p.championId)) {
      throw new InvalidSample("participant");
    }
    seen.add(p.participantId);
    if (![100, 200].includes(p.teamId) || typeof p.win !== "boolean") throw new InvalidSample("outcome");
    const team = teams.get(p.teamId) ?? { wins: p.win, size: 0 };
    if (team.wins !== p.win) throw new InvalidSample("outcome");
    team.size++;
    teams.set(p.teamId, team);
    if (p.augments.length !== 6 || p.augments.some(id => id !== null && !positiveId(id))) {
      throw new InvalidSample("augment-slot");
    }
    if (p.items.length !== 7 || p.items.some(id => id !== null && !positiveId(id))) {
      throw new InvalidSample("item-slot");
    }
    if (p.spells.length !== 2 || p.spells.some((id) => id !== null && !positiveId(id))) {
      throw new InvalidSample("spell-slot");
    }
  }
  if (teams.get(100)?.size !== 5 || teams.get(200)?.size !== 5 || teams.get(100)?.wins === teams.get(200)?.wins) {
    throw new InvalidSample("teams");
  }
  return patch;
}
