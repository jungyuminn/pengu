import type { GameflowSession } from "./game-champion";

export function queueFromGameflow(session: GameflowSession | null): {
  queueId: number | null;
  gameMode: string | null;
} {
  const queueId = Number(session?.gameData?.queue?.id);
  const gameMode = String(session?.gameData?.queue?.gameMode ?? session?.map?.gameMode ?? "").trim();
  return {
    queueId: Number.isFinite(queueId) && queueId > 0 ? queueId : null,
    gameMode: gameMode || null,
  };
}
