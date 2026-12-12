import { isArenaQueue } from "./arena";
import { isMayhemQueue } from "./mayhem";

export type OverlayLane = "mayhem" | "arena" | "none";

export function overlayLaneFor(queueId?: number | null, gameMode?: string | null): OverlayLane {
  if (isArenaQueue(queueId, gameMode)) return "arena";
  if (isMayhemQueue(queueId, gameMode)) return "mayhem";
  return "none";
}
