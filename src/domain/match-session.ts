const ACTIVE_MATCH = new Set(["GameStart", "InProgress", "Reconnect"]);

export function inActiveMatch(phase: string | null | undefined): boolean {
  return ACTIVE_MATCH.has(phase ?? "");
}

export function leftActiveMatch(
  previous: string | null | undefined,
  next: string | null | undefined,
): boolean {
  return inActiveMatch(previous) && !inActiveMatch(next);
}
