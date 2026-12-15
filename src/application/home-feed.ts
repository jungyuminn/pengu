import type { AugmentStat, Rarity, StatsSnapshot } from "../domain/augment";
import type { ChampionStat } from "../domain/champion";
import type { Grade } from "../domain/grade";
import { homeMetaAugments, homeMetaChampions } from "../domain/home-meta";
import { averageKda, formatKda } from "../domain/kda";
import {
  seasonMayhemMatches,
  seasonMayhemRecord,
  type MayhemMatch,
  type MayhemProfile,
} from "../domain/mayhem";
import { pickMvpIndex } from "../domain/match-mvp";
import { patchNotesLabel } from "../domain/patch-notes";
import { sampleCountLabel } from "./data-refresh-label";
import { toHomePlayers, type HomeMatchAssets, type HomeMatchPlayer } from "./home-match-players";
import type { ProfileMmr } from "./lookup-profile-mmr";
import { profileIconUrl } from "./profile-icon";

export type { HomeMatchPlayer };

const HOME_MATCHES = 20;

export interface HomeChampion {
  id: number;
  name: string;
  iconUrl: string | null;
  grade: Grade;
  pickRate: number | null;
  winRate: number | null;
}

export interface HomeAugment {
  id: number | null;
  name: string;
  iconUrl: string | null;
  rarity: Rarity;
  grade: Grade;
  pickRate: number | null;
  winRate: number | null;
}

export interface HomeMatch {
  gameId: number;
  playedAt: number;
  championId: number;
  championName: string;
  championIconUrl: string | null;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  kda: string;
  durationSec: number;
  mvp: boolean;
  augments: Array<{ id: number; name: string; iconUrl: string | null; description: string | null }>;
  players: HomeMatchPlayer[];
}

export interface HomeFeed {
  patch: string;
  patchLabel: string;
  sampleGames: number | null;
  sampleLabel: string;
  metaChampions: HomeChampion[];
  metaAugments: HomeAugment[];
  account: { puuid: string; gameName: string; tagLine: string; iconUrl: string | null } | null;
  games: number;
  wins: number;
  winRate: number | null;
  kda: string | null;
  mmr: ProfileMmr | null;
  matches: HomeMatch[];
}

export function buildHomeFeed(
  snapshot: StatsSnapshot | null,
  profile: MayhemProfile | null,
  augmentIcons: Map<number, string>,
  augmentTexts: Map<number, string> = new Map(),
  itemIcons: Map<string, string> = new Map(),
  spellIcons: Map<string, string> = new Map(),
  itemNames: Map<number, string> = new Map(),
  itemTexts: Map<number, string> = new Map(),
  itemGolds: Map<number, number> = new Map(),
): HomeFeed {
  const champions = snapshot?.champions ?? [];
  const augments = snapshot?.augments ?? [];
  const matches = profile?.matches ?? [];
  const record = seasonMayhemRecord(profile?.record?.length ? profile.record : matches);
  const seasonGames = seasonMayhemMatches(matches);
  const wins = record.filter((row) => row.win).length;
  const assets: HomeMatchAssets = { augmentIcons, augmentTexts, itemIcons, itemNames, itemTexts, itemGolds, spellIcons };

  return {
    patch: snapshot?.patch ?? "",
    patchLabel: patchNotesLabel(snapshot?.patch ?? ""),
    sampleGames: snapshot?.games ?? null,
    sampleLabel: sampleCountLabel(snapshot?.games),
    metaChampions: homeMetaChampions(champions).map(toHomeChampion),
    metaAugments: homeMetaAugments(augments).map((row) => toHomeAugment(row, augmentIcons)),
    account: profile
      ? {
          puuid: profile.puuid,
          gameName: profile.gameName,
          tagLine: profile.tagLine,
          iconUrl: profileIconUrl(profile.profileIconId),
        }
      : null,
    games: record.length,
    wins,
    winRate: record.length ? (wins / record.length) * 100 : null,
    kda: averageKda(seasonGames.length ? seasonGames : matches),
    mmr: null,
    matches: matches.slice(0, HOME_MATCHES).map((row) => listedMatch(row, profile, champions, augments, assets)),
  };
}

export function hydrateHomeMatch(
  match: MayhemMatch,
  profile: MayhemProfile,
  snapshot: StatsSnapshot | null,
  augmentIcons: Map<number, string>,
  augmentTexts: Map<number, string> = new Map(),
  itemIcons: Map<string, string> = new Map(),
  spellIcons: Map<string, string> = new Map(),
  itemNames: Map<number, string> = new Map(),
  itemTexts: Map<number, string> = new Map(),
  itemGolds: Map<number, number> = new Map(),
): HomeMatch {
  const assets: HomeMatchAssets = { augmentIcons, augmentTexts, itemIcons, itemNames, itemTexts, itemGolds, spellIcons };
  const listed = listedMatch(match, profile, snapshot?.champions ?? [], snapshot?.augments ?? [], assets);
  return {
    ...listed,
    players: toHomePlayers(match, profile.puuid, snapshot?.champions ?? [], snapshot?.augments ?? [], assets),
  };
}

function listedMatch(
  row: MayhemMatch,
  profile: MayhemProfile | null,
  champions: ChampionStat[],
  augments: AugmentStat[],
  assets: HomeMatchAssets,
): HomeMatch {
  return {
    gameId: row.gameId,
    playedAt: row.playedAt,
    championId: row.championId,
    championName: championName(champions, row.championId),
    championIconUrl: champions.find((item) => item.id === row.championId)?.iconUrl ?? null,
    win: row.win,
    kills: row.kills,
    deaths: row.deaths,
    assists: row.assists,
    kda: formatKda(row.kills, row.deaths, row.assists),
    durationSec: row.durationSec || 0,
    mvp: isSelfMvp(row, profile?.puuid ?? ""),
    augments: row.augmentIds.map((id) => ({
      id,
      name: augmentName(augments, id),
      iconUrl: assets.augmentIcons.get(id) ?? null,
      description: assets.augmentTexts.get(id) ?? null,
    })),
    players: [],
  };
}

function isSelfMvp(match: MayhemMatch, puuid: string): boolean {
  const players = match.players ?? [];
  if (!puuid || players.length < 2) return false;
  const index = pickMvpIndex(players);
  return index != null && players[index]?.puuid === puuid;
}

function toHomeChampion(item: ChampionStat): HomeChampion {
  return {
    id: item.id,
    name: item.names.ko || item.names.en,
    iconUrl: item.iconUrl,
    grade: item.grade,
    pickRate: item.pickRate,
    winRate: item.winRate,
  };
}

function toHomeAugment(row: AugmentStat, icons: Map<number, string>): HomeAugment {
  const id = row.numericId;
  return {
    id,
    name: row.names.ko || row.names.en,
    iconUrl: id != null ? (icons.get(id) ?? null) : null,
    rarity: row.rarity,
    grade: row.grade,
    pickRate: row.pickRate,
    winRate: row.winRate,
  };
}

function championName(champions: ChampionStat[], id: number): string {
  return champions.find((item) => item.id === id)?.names.ko || `#${id}`;
}

function augmentName(augments: AugmentStat[], id: number): string {
  return augments.find((row) => row.numericId === id)?.names.ko || "";
}
