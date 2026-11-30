import { isLocalSnapshot, type StatsSnapshot } from "../domain/augment";

export function isSyncedToday(syncedAt: string, now = new Date()): boolean {
  const then = new Date(syncedAt);
  if (Number.isNaN(then.getTime())) return false;
  return then.toDateString() === now.toDateString();
}

export function localStatsFresh(snapshot: StatsSnapshot | null, now = new Date()): snapshot is StatsSnapshot {
  return isLocalSnapshot(snapshot) && isSyncedToday(snapshot.syncedAt, now);
}
