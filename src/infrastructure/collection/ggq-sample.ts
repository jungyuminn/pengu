import { InvalidSample, type MatchSample } from "../../domain/collection-match";
import type { LcuGame } from "../lcu/match-mapper";
import { accountRef, lcuSample } from "./lcu-sample";

interface GqParticipant {
  participantId?: number;
  teamId?: number;
  championId?: number;
  win?: boolean;
  puuid?: string;
  riotIdGameName?: string;
  riotIdTagline?: string;
  profileIcon?: number;
  profileIconId?: number;
  items?: unknown[];
  playerAugments?: unknown[];
  summonerSpells?: unknown[];
}

interface GqMatch {
  gameId?: number;
  gameVersion?: string;
  platformId?: string;
  queueId?: number;
  gameMode?: string;
  participants?: GqParticipant[];
}

export function ggqSample(raw: unknown): { sample: MatchSample; peers: Array<readonly [string, string]> } {
  if (!raw || typeof raw !== "object") throw new InvalidSample("game-shape");
  const match = raw as GqMatch;
  const result = lcuSample(asLcuGame(match));
  const peers: Array<readonly [string, string]> = [];
  const seen = new Set<string>();
  for (const row of match.participants ?? []) {
    const puuid = typeof row.puuid === "string" ? row.puuid.trim() : "";
    if (!puuid || seen.has(puuid)) continue;
    seen.add(puuid);
    peers.push([accountRef(puuid), puuid]);
  }
  return { sample: result.sample, peers };
}

function asLcuGame(match: GqMatch): LcuGame {
  const rows = match.participants;
  if (!Array.isArray(rows)) throw new InvalidSample("participants");
  return {
    gameId: match.gameId,
    gameVersion: match.gameVersion,
    platformId: match.platformId,
    queueId: match.queueId,
    gameMode: match.gameMode,
    participantIdentities: rows.map(row => ({
      participantId: row.participantId,
      player: {
        puuid: row.puuid,
        gameName: row.riotIdGameName,
        tagLine: row.riotIdTagline,
        profileIconId: row.profileIconId ?? row.profileIcon,
      },
    })),
    participants: rows.map(row => ({
      participantId: row.participantId,
      teamId: row.teamId,
      championId: row.championId,
      spell1Id: slot(row.summonerSpells, 0) ?? undefined,
      spell2Id: slot(row.summonerSpells, 1) ?? undefined,
      stats: {
        win: row.win,
        playerAugment1: slot(row.playerAugments, 0),
        playerAugment2: slot(row.playerAugments, 1),
        playerAugment3: slot(row.playerAugments, 2),
        playerAugment4: slot(row.playerAugments, 3),
        playerAugment5: slot(row.playerAugments, 4),
        playerAugment6: slot(row.playerAugments, 5),
        item0: slot(row.items, 0),
        item1: slot(row.items, 1),
        item2: slot(row.items, 2),
        item3: slot(row.items, 3),
        item4: slot(row.items, 4),
        item5: slot(row.items, 5),
        item6: slot(row.items, 6),
      },
    })),
  };
}

function slot(values: unknown[] | undefined, index: number): number | undefined {
  if (!Array.isArray(values)) return undefined;
  const id = Number(values[index]);
  return Number.isFinite(id) && id > 0 ? id : 0;
}
