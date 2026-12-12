import { isArenaQueue, type ArenaMatch } from "../../domain/arena";
import { augmentSlotsOf, type LcuGame, type LcuParticipant } from "./match-mapper";

export type ArenaLook =
  | { kind: "ignore" }
  | { kind: "unknown"; gameId: number }
  | { kind: "played"; match: ArenaMatch };

export function mapArenaGame(raw: unknown, puuid: string): ArenaLook {
  if (!raw || typeof raw !== "object") return { kind: "ignore" };
  const game = raw as LcuGame;
  const gameId = Number(game.gameId);
  if (!Number.isFinite(gameId) || gameId <= 0) return { kind: "ignore" };
  if (!isArenaQueue(game.queueId, game.gameMode)) return { kind: "ignore" };

  const participant = findParticipant(game, puuid);
  if (!participant) return { kind: "unknown", gameId };
  const stats = participant.stats ?? participant;
  const placement = placementOf(stats);
  if (placement == null) return { kind: "unknown", gameId };

  const championId = Number(participant.championId) || 0;
  if (championId <= 0) return { kind: "unknown", gameId };
  return {
    kind: "played",
    match: {
      gameId,
      playedAt: Number(game.gameCreation) || 0,
      championId,
      placement,
      kills: Number(stats.kills) || 0,
      deaths: Number(stats.deaths) || 0,
      assists: Number(stats.assists) || 0,
      augmentIds: augmentIdsOf(stats),
    },
  };
}

export function arenaGameId(raw: unknown): number | null {
  if (!raw || typeof raw !== "object") return null;
  const game = raw as LcuGame;
  if (!isArenaQueue(game.queueId, game.gameMode)) return null;
  const gameId = Number(game.gameId);
  return Number.isFinite(gameId) && gameId > 0 ? gameId : null;
}

function findParticipant(game: LcuGame, puuid: string): LcuParticipant | null {
  const identity = game.participantIdentities?.find((row) => row.player?.puuid === puuid);
  if (identity?.participantId == null) return null;
  return game.participants?.find((row) => row.participantId === identity.participantId) ?? null;
}

function augmentIdsOf(stats: LcuParticipant): number[] {
  return augmentSlotsOf(stats).flatMap((id) => {
    const value = Number(id);
    return Number.isFinite(value) && value > 0 ? [value] : [];
  });
}

function placementOf(stats: LcuParticipant): number | null {
  for (const value of [stats.subteamPlacement, stats.placement]) {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}
