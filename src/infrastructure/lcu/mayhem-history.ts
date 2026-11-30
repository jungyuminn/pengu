import type { MayhemHistorySource } from "../../application/ports";
import { hasMayhemBoard, type MayhemMatch, type MayhemProfile } from "../../domain/mayhem";
import { gamesFromList, mapMayhemGame, mayhemGameId, summonerName, type LcuMatchList, type LcuSummoner } from "./match-mapper";
import { readLockfile } from "./lockfile";
import { lcuGetJson } from "./request";

const PAGE_SIZE = 20;
const DETAIL_CONCURRENCY = 6;

export type MayhemJson = <T>(pathname: string) => Promise<T | null>;

export class LcuMayhemHistory implements MayhemHistorySource {
  constructor(private readonly getJson: MayhemJson | null = null) {}

  async fetchRecent(knownIds: ReadonlySet<number>, pages: number): Promise<MayhemProfile | null> {
    const getJson = this.getJson ?? await sessionGetJson();
    if (!getJson) return null;
    const summoner = summonerName((await getJson<LcuSummoner>("/lol-summoner/v1/current-summoner")) ?? {});
    if (!summoner) return null;

    const matches: MayhemMatch[] = [];
    const seen = new Set<number>();
    for (let page = 0; page < Math.max(1, pages); page += 1) {
      const begin = page * PAGE_SIZE;
      const list = await getJson<LcuMatchList>(
        `/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=${begin}&endIndex=${begin + PAGE_SIZE - 1}`,
      );
      const games = gamesFromList(list);
      if (!games.length) break;
      const resolved = await mapPool(games, DETAIL_CONCURRENCY, (raw) => resolveMatch(getJson, raw, summoner.puuid, knownIds));
      for (const match of resolved) {
        if (!match || seen.has(match.gameId)) continue;
        seen.add(match.gameId);
        matches.push(match);
      }
    }

    return { ...summoner, matches };
  }
}

async function sessionGetJson(): Promise<MayhemJson | null> {
  const lockfile = await readLockfile();
  if (!lockfile) return null;
  return (pathname) => lcuGetJson(pathname, lockfile);
}

async function resolveMatch(
  getJson: MayhemJson,
  raw: unknown,
  puuid: string,
  knownIds: ReadonlySet<number>,
): Promise<MayhemMatch | null> {
  const listed = mapMayhemGame(raw, puuid);
  if (hasMayhemBoard(listed)) return listed;
  const gameId = listed?.gameId ?? mayhemGameId(raw);
  if (!gameId || knownIds.has(gameId)) return listed;
  const detail = await getJson<unknown>(`/lol-match-history/v1/games/${gameId}`);
  return mapMayhemGame(detail, puuid) ?? listed;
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
