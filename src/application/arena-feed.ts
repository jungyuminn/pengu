import { isArenaFirst, type ArenaMatch, type ArenaProfile } from "../domain/arena";
import type { AugmentStat } from "../domain/augment";
import type { ChampionStat } from "../domain/champion";
import { averageKda, formatKda } from "../domain/kda";
import { profileIconUrl } from "./profile-icon";

const ARENA_LISTED = 20;

export interface ArenaChampionWin {
  id: number;
  name: string;
  iconUrl: string | null;
  wins: number;
  lastPlayedAt: number;
}

export interface ArenaListedMatch {
  gameId: number;
  championId: number;
  championName: string;
  championIconUrl: string | null;
  placement: number;
  first: boolean;
  kills: number;
  deaths: number;
  assists: number;
  kda: string;
  augments: Array<{ id: number; name: string; iconUrl: string | null; description: string | null }>;
}

export interface ArenaFeed {
  account: { gameName: string; tagLine: string; iconUrl: string | null } | null;
  totalWins: number;
  ownedChampions: number;
  games: number;
  kda: string | null;
  champions: ArenaChampionWin[];
  matches: ArenaListedMatch[];
}

export function buildArenaFeed(
  profile: ArenaProfile | null,
  champions: ChampionStat[],
  augments: AugmentStat[] = [],
  icons: ReadonlyMap<number, string> = new Map(),
  texts: ReadonlyMap<number, string> = new Map(),
): ArenaFeed {
  const wins = profile?.wins ?? [];
  const tallies = new Map<number, { wins: number; lastPlayedAt: number }>();
  for (const row of wins) {
    if (row.championId <= 0) continue;
    const previous = tallies.get(row.championId);
    if (previous) {
      previous.wins += 1;
      previous.lastPlayedAt = Math.max(previous.lastPlayedAt, row.playedAt);
      continue;
    }
    tallies.set(row.championId, { wins: 1, lastPlayedAt: row.playedAt });
  }

  const listed: ArenaChampionWin[] = champions.flatMap((champ) => {
    if (champ.id <= 0) return [];
    const tally = tallies.get(champ.id);
    return [{
      id: champ.id,
      name: champ.names.ko || champ.names.en || `#${champ.id}`,
      iconUrl: champ.iconUrl ?? null,
      wins: tally?.wins ?? 0,
      lastPlayedAt: tally?.lastPlayedAt ?? 0,
    }];
  });
  const listedIds = new Set(listed.map((row) => row.id));
  for (const [id, tally] of tallies) {
    if (listedIds.has(id)) continue;
    listed.push({ id, name: `#${id}`, iconUrl: null, wins: tally.wins, lastPlayedAt: tally.lastPlayedAt });
  }
  listed.sort((left, right) => left.name.localeCompare(right.name, "ko"));

  const matches = [...(profile?.matches ?? [])].sort((left, right) => right.playedAt - left.playedAt);
  return {
    account: profile
      ? {
          gameName: profile.gameName,
          tagLine: profile.tagLine,
          iconUrl: profileIconUrl(profile.profileIconId),
        }
      : null,
    totalWins: wins.length,
    ownedChampions: listed.filter((row) => row.wins > 0).length,
    games: matches.length,
    kda: averageKda(matches),
    champions: listed,
    matches: matches.slice(0, ARENA_LISTED).map((row) => listedArenaMatch(row, champions, augments, icons, texts)),
  };
}

function listedArenaMatch(
  row: ArenaMatch,
  champions: ChampionStat[],
  catalog: AugmentStat[],
  icons: ReadonlyMap<number, string>,
  texts: ReadonlyMap<number, string>,
): ArenaListedMatch {
  const champ = champions.find((item) => item.id === row.championId);
  return {
    gameId: row.gameId,
    championId: row.championId,
    championName: champ?.names.ko || champ?.names.en || `#${row.championId}`,
    championIconUrl: champ?.iconUrl ?? null,
    placement: row.placement,
    first: isArenaFirst(row.placement),
    kills: row.kills,
    deaths: row.deaths,
    assists: row.assists,
    kda: formatKda(row.kills, row.deaths, row.assists),
    augments: (row.augmentIds ?? []).map((id) => ({
      id,
      name: catalog.find((item) => item.numericId === id)?.names.ko || "",
      iconUrl: icons.get(id) ?? null,
      description: texts.get(id) ?? null,
    })),
  };
}
