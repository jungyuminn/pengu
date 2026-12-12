import type { ArenaProfile } from "../domain/arena";
import type { MayhemProfile } from "../domain/mayhem";

export function personalHistoryMark(
  mayhem: MayhemProfile | null | undefined,
  arena: ArenaProfile | null | undefined,
): string {
  return [
    mayhem?.record?.length ?? 0,
    mayhem?.record?.[0]?.gameId ?? 0,
    mayhem?.matches[0]?.gameId ?? 0,
    arena?.wins.length ?? 0,
    arena?.wins[0]?.gameId ?? 0,
    arena?.matches?.length ?? 0,
    arena?.matches?.[0]?.gameId ?? 0,
  ].join(":");
}
