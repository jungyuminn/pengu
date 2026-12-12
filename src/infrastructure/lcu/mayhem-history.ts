import type { MayhemHistorySource } from "../../application/ports";
import {
  hasMayhemBoard,
  MAYHEM_CATCH_UP_PAGES,
  MAYHEM_MATCH_CAP,
  type MayhemMatch,
  type MayhemProfile,
  type MayhemResult,
} from "../../domain/mayhem";
import { openSgpHistory, SGP_HISTORY_CAP, type SgpHistory } from "../collection/sgp-history";
import { gamesFromList, mapMayhemGame, mayhemGameId, summonerName, type LcuMatchList, type LcuSummoner } from "./match-mapper";
import { readLockfile } from "./lockfile";
import { lcuGetJson } from "./request";

const PAGE_SIZE = 20;
const DETAIL_CONCURRENCY = 6;

export type MayhemJson = <T>(pathname: string) => Promise<T | null>;

export class LcuMayhemHistory implements MayhemHistorySource {
  constructor(
    private readonly getJson: MayhemJson | null = null,
    private readonly openSgp: typeof openSgpHistory = openSgpHistory,
  ) {}

  async fetchRecent(knownIds: ReadonlySet<number>, pages: number): Promise<MayhemProfile | null> {
    const getJson = this.getJson ?? await sessionGetJson();
    if (!getJson) return null;
    const summoner = summonerName((await getJson<LcuSummoner>("/lol-summoner/v1/current-summoner")) ?? {});
    if (!summoner) return null;

    if (pages >= MAYHEM_CATCH_UP_PAGES) {
      try {
        const sgp = await this.openSgp(getJson);
        if (sgp) {
          const fromSgp = await this.fromSgp(sgp, getJson, summoner.puuid, knownIds);
          return { ...summoner, ...fromSgp, sessionCatchUp: true };
        }
      } catch {
        // Fall through to the short LCU window.
      }
    }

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
      takeMatches(matches, seen, resolved);
    }

    return { ...summoner, matches, record: resultsOf(matches) };
  }

  private async fromSgp(
    sgp: SgpHistory,
    getJson: MayhemJson,
    puuid: string,
    knownIds: ReadonlySet<number>,
  ) {
    const ids: number[] = [];
    const record: MayhemResult[] = [];
    for (let start = 0; start < SGP_HISTORY_CAP; ) {
      const page = await sgp.mayhemRecord(puuid, start);
      ids.push(...page.gameIds);
      record.push(...page.results);
      if (page.nextPage == null) break;
      start = page.nextPage;
    }
    const newest = ids.slice(0, MAYHEM_MATCH_CAP);
    const resolved = await mapPool(newest, DETAIL_CONCURRENCY, (gameId) =>
      resolveId(getJson, gameId, puuid, knownIds),
    );
    const matches: MayhemMatch[] = [];
    takeMatches(matches, new Set(), resolved);
    return { matches, record: record.length ? record : resultsOf(matches) };
  }
}

function resultsOf(matches: MayhemMatch[]): MayhemResult[] {
  return matches.flatMap((row) =>
    row.gameId > 0 ? [{ gameId: row.gameId, win: row.win, patch: row.patch ?? null }] : [],
  );
}

function takeMatches(into: MayhemMatch[], seen: Set<number>, resolved: Array<MayhemMatch | null>) {
  for (const match of resolved) {
    if (!match || seen.has(match.gameId)) continue;
    seen.add(match.gameId);
    into.push(match);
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
  return (await resolveId(getJson, gameId, puuid, knownIds)) ?? listed;
}

async function resolveId(
  getJson: MayhemJson,
  gameId: number,
  puuid: string,
  knownIds: ReadonlySet<number>,
): Promise<MayhemMatch | null> {
  if (knownIds.has(gameId)) return null;
  const detail = await getJson<unknown>(`/lol-match-history/v1/games/${gameId}`);
  return mapMayhemGame(detail, puuid);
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
