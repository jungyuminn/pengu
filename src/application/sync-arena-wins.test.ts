import { describe, expect, it } from "vitest";
import { ARENA_CATCH_UP_PAGES, type ArenaProfile } from "../domain/arena";
import { arenaHistoryPages, SyncArenaWins } from "./sync-arena-wins";

describe("SyncArenaWins", () => {
  it("merges first-place games onto the stored account", async () => {
    const store = memoryStore({
      puuid: "p",
      gameName: "펭귄",
      tagLine: "KR1",
      wins: [win(1, 1, 81)],
      seen: [1],
    });
    const sync = new SyncArenaWins(
      {
        fetchRecent: async () => ({
          puuid: "p",
          gameName: "펭귄",
          tagLine: "KR1",
          profileIconId: 29,
          wins: [win(2, 2, 22)],
          seen: [2, 9],
        }),
      },
      store,
    );
    const profile = await sync.execute(true);
    expect(profile?.wins.map((row) => row.gameId)).toEqual([2, 1]);
    expect(profile?.seen).toEqual([2, 9, 1]);
    expect(profile?.profileIconId).toBe(29);
  });

  it("scans the session window until catch-up finishes, then only the newest page", async () => {
    expect(arenaHistoryPages(null, false)).toBe(ARENA_CATCH_UP_PAGES);
    expect(arenaHistoryPages({ puuid: "p", gameName: "펭귄", tagLine: "KR1", wins: [win(1, 1, 81)], seen: [1, 9] }, false))
      .toBe(ARENA_CATCH_UP_PAGES);
    const stored = {
      puuid: "p",
      gameName: "펭귄",
      tagLine: "KR1",
      wins: [win(1, 1, 81)],
      seen: [1],
      matches: [],
      sessionCatchUp: true,
    };
    expect(arenaHistoryPages({ ...stored, matches: undefined }, false)).toBe(ARENA_CATCH_UP_PAGES);
    expect(arenaHistoryPages({
      ...stored,
      matches: [{ gameId: 1, playedAt: 1, championId: 81, placement: 1, kills: 0, deaths: 0, assists: 0 }] as never,
    }, false)).toBe(ARENA_CATCH_UP_PAGES);
    expect(arenaHistoryPages(stored, false)).toBe(1);
    expect(arenaHistoryPages(stored, true)).toBe(5);

    const known: number[][] = [];
    const pages: number[] = [];
    const store = memoryStore({ puuid: "p", gameName: "펭귄", tagLine: "KR1", wins: [win(1, 1, 81)], seen: [1, 9] });
    const sync = new SyncArenaWins(
      {
        fetchRecent: async (ids, count) => {
          known.push([...ids].sort((left, right) => left - right));
          pages.push(count);
          return { puuid: "p", gameName: "펭귄", tagLine: "KR1", wins: [win(9, 9, 22)], seen: [9], sessionCatchUp: true };
        },
      },
      store,
    );
    const profile = await sync.execute(false);
    expect(pages).toEqual([ARENA_CATCH_UP_PAGES]);
    expect(known[0]).toEqual([]);
    expect(profile?.wins.map((row) => row.gameId)).toEqual([9, 1]);
    expect(profile?.sessionCatchUp).toBe(true);
    expect((await store.readActive())?.sessionCatchUp).toBe(true);
  });
});

function win(gameId: number, playedAt: number, championId: number) {
  return { gameId, playedAt, championId };
}

function memoryStore(active: ArenaProfile) {
  const files = new Map<string, ArenaProfile>([[active.puuid, {
    ...active,
    wins: [...active.wins],
    seen: [...active.seen],
    matches: active.matches ? [...active.matches] : active.matches,
  }]]);
  let current = active.puuid;
  return {
    readActive: async () => files.get(current) ?? null,
    read: async (puuid: string) => files.get(puuid) ?? null,
    write: async (profile: ArenaProfile) => {
      current = profile.puuid;
      files.set(profile.puuid, profile);
    },
  };
}
