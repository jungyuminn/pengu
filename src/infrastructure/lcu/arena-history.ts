import type { ArenaHistorySource } from "../../application/ports";
import { isArenaFirst, type ArenaMatch, type ArenaProfile, type ArenaWin } from "../../domain/arena";
import { openSgpHistory, SGP_HISTORY_CAP, type SgpHistory } from "../collection/sgp-history";
import { arenaGameId, mapArenaGame, type ArenaLook } from "./arena-mapper";
import { gamesFromList, summonerName, type LcuMatchList, type LcuSummoner } from "./match-mapper";
import { readLockfile } from "./lockfile";
import { lcuGetJson } from "./request";

const PAGE_SIZE = 20;
const DETAIL_CONCURRENCY = 6;
const CATCH_UP_PAGES = 5;

type ArenaJson = <T>(pathname: string) => Promise<T | null>;

export class LcuArenaHistory implements ArenaHistorySource {
  constructor(
    private readonly getJson: ArenaJson | null = null,
    private readonly openSgp: typeof openSgpHistory = openSgpHistory,
  ) {}

  async fetchRecent(knownIds: ReadonlySet<number>, pages: number): Promise<ArenaProfile | null> {
    const getJson = this.getJson ?? await sessionGetJson();
    if (!getJson) return null;
    const summoner = summonerName((await getJson<LcuSummoner>("/lol-summoner/v1/current-summoner")) ?? {});
    if (!summoner) return null;

    if (pages >= CATCH_UP_PAGES) {
      try {
        const sgp = await this.openSgp(getJson);
        if (sgp) {
          const fromSgp = await this.fromSgp(sgp, getJson, summoner.puuid, knownIds);
          if (fromSgp) return { ...summoner, ...fromSgp, sessionCatchUp: true };
        }
      } catch {
        // Fall through to the short LCU window.
      }
    }

    const collected = emptyCollected();
    for (let page = 0; page < Math.max(1, pages); page += 1) {
      const begin = page * PAGE_SIZE;
      const list = await getJson<LcuMatchList>(
        `/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=${begin}&endIndex=${begin + PAGE_SIZE - 1}`,
      );
      const games = gamesFromList(list);
      if (!games.length) break;
      const resolved = await mapPool(games, DETAIL_CONCURRENCY, (raw) =>
        resolveGame(getJson, raw, summoner.puuid, knownIds),
      );
      takeLooks(collected, resolved);
    }
    return { ...summoner, ...collected };
  }

  private async fromSgp(
    sgp: SgpHistory,
    getJson: ArenaJson,
    puuid: string,
    knownIds: ReadonlySet<number>,
  ) {
    const ids: number[] = [];
    for (let start = 0; start < SGP_HISTORY_CAP; ) {
      const page = await sgp.arenaIds(puuid, start);
      ids.push(...page.gameIds);
      if (page.nextPage == null) break;
      start = page.nextPage;
    }
    const collected = emptyCollected();
    const resolved = await mapPool(ids, DETAIL_CONCURRENCY, (gameId) => resolveId(getJson, gameId, puuid, knownIds));
    takeLooks(collected, resolved);
    return collected;
  }
}

function emptyCollected(): { wins: ArenaWin[]; seen: number[]; matches: ArenaMatch[] } {
  return { wins: [], seen: [], matches: [] };
}

function takeLooks(into: { wins: ArenaWin[]; seen: number[]; matches: ArenaMatch[] }, looks: ArenaLook[]) {
  const classified = new Set(into.seen);
  for (const look of looks) {
    if (look.kind !== "played") continue;
    const match = look.match;
    if (classified.has(match.gameId)) continue;
    classified.add(match.gameId);
    into.seen.push(match.gameId);
    into.matches.push(match);
    if (!isArenaFirst(match.placement)) continue;
    into.wins.push({ gameId: match.gameId, playedAt: match.playedAt, championId: match.championId });
  }
}

async function sessionGetJson(): Promise<ArenaJson | null> {
  const lockfile = await readLockfile();
  if (!lockfile) return null;
  return (pathname) => lcuGetJson(pathname, lockfile);
}

async function resolveGame(
  getJson: ArenaJson,
  raw: unknown,
  puuid: string,
  knownIds: ReadonlySet<number>,
): Promise<ArenaLook> {
  const listed = mapArenaGame(raw, puuid);
  if (listed.kind === "ignore") return listed;
  const gameId = listed.kind === "played" ? listed.match.gameId : listed.gameId;
  if (knownIds.has(gameId)) return { kind: "ignore" };
  if (listed.kind !== "unknown") return listed;
  return resolveId(getJson, arenaGameId(raw) ?? gameId, puuid, knownIds);
}

async function resolveId(
  getJson: ArenaJson,
  gameId: number,
  puuid: string,
  knownIds: ReadonlySet<number>,
): Promise<ArenaLook> {
  if (knownIds.has(gameId)) return { kind: "ignore" };
  const detail = await getJson<unknown>(`/lol-match-history/v1/games/${gameId}`);
  if (!detail) return { kind: "unknown", gameId };
  return mapArenaGame(detail, puuid);
}

async function mapPool<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await work(items[index]!);
    }
  }));
  return out;
}
