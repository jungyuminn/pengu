import { ARENA_CATCH_UP_PAGES, hasArenaAugments, type ArenaProfile } from "../domain/arena";
import { mergeArenaMatches, mergeArenaSeen, mergeArenaWins } from "./merge-arena-wins";
import type { ArenaHistorySource, ArenaHistoryStore } from "./ports";

const DEEP_PAGES = 5;
const FRESH_PAGES = 1;
const DEEP_EVERY_MS = 6 * 60 * 60 * 1000;

export function arenaHistoryPages(profile: ArenaProfile | null, deep: boolean): number {
  if (!profile?.sessionCatchUp || !Array.isArray(profile.matches)) return ARENA_CATCH_UP_PAGES;
  if (profile.matches.some((row) => !hasArenaAugments(row))) return ARENA_CATCH_UP_PAGES;
  return deep ? DEEP_PAGES : FRESH_PAGES;
}

export class SyncArenaWins {
  private busy: Promise<ArenaProfile | null> | null = null;
  private lastDeepAt = Date.now();

  constructor(
    private readonly source: ArenaHistorySource,
    private readonly store: ArenaHistoryStore,
  ) {}

  execute(forceDeep = false): Promise<ArenaProfile | null> {
    if (this.busy) return this.busy;
    this.busy = this.run(forceDeep).finally(() => {
      this.busy = null;
    });
    return this.busy;
  }

  private async run(forceDeep: boolean): Promise<ArenaProfile | null> {
    const active = await this.store.readActive();
    const deep = forceDeep || Date.now() - this.lastDeepAt > DEEP_EVERY_MS;
    const pages = arenaHistoryPages(active, deep);
    const known = new Set((active?.matches ?? []).filter(hasArenaAugments).map((row) => row.gameId));
    if (pages < ARENA_CATCH_UP_PAGES) {
      for (const id of active?.seen ?? []) known.add(id);
    }
    const incoming = await this.source.fetchRecent(known, pages);
    if (!incoming) return active;
    if (deep) this.lastDeepAt = Date.now();

    const stored = incoming.puuid === active?.puuid ? active : await this.store.read(incoming.puuid);
    const profile: ArenaProfile = {
      puuid: incoming.puuid,
      gameName: incoming.gameName || stored?.gameName || "",
      tagLine: incoming.tagLine || stored?.tagLine || "",
      profileIconId: incoming.profileIconId ?? stored?.profileIconId ?? null,
      wins: mergeArenaWins(stored?.wins ?? [], incoming.wins),
      seen: mergeArenaSeen(stored?.seen ?? [], incoming.seen),
      matches: mergeArenaMatches(stored?.matches ?? [], incoming.matches ?? []),
      sessionCatchUp: incoming.sessionCatchUp || stored?.sessionCatchUp,
    };
    await this.store.write(profile);
    return profile;
  }
}
