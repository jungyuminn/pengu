import type { HistoryPage } from "../../application/collect-matches";
import { isArenaQueue } from "../../domain/arena";
import { InvalidSample } from "../../domain/collection-match";
import type { MayhemResult } from "../../domain/mayhem";
import { mapMayhemResult, type LcuGame } from "../lcu/match-mapper";
import { listedMayhemPage } from "./listed-history";
import { timedAsync } from "./collect-timings";

export const SGP_HISTORY_CAP = 1000;
export const SGP_HISTORY_PAGE = 200;
export const KR_SGP_ORIGIN = "https://apne1-red.pp.sgp.pvp.net";

export type SgpGetJson = (url: string, token: string) => Promise<unknown>;

export class SgpHistory {
  constructor(
    private readonly token: string,
    private readonly getJson: SgpGetJson = fetchSgpJson,
  ) {}

  async page(puuid: string, startIndex: number): Promise<HistoryPage> {
    return sgpMayhemPage(await this.summary(puuid, startIndex), startIndex);
  }

  async arenaIds(puuid: string, startIndex: number): Promise<{ gameIds: number[]; nextPage: number | null }> {
    return sgpArenaIds(await this.summary(puuid, startIndex), startIndex);
  }

  async mayhemRecord(
    puuid: string,
    startIndex: number,
  ): Promise<{ gameIds: number[]; results: MayhemResult[]; nextPage: number | null }> {
    return sgpMayhemRecord(await this.summary(puuid, startIndex), puuid, startIndex);
  }

  private async summary(puuid: string, startIndex: number): Promise<unknown> {
    if (!Number.isSafeInteger(startIndex) || startIndex < 0 || startIndex >= SGP_HISTORY_CAP) {
      throw new InvalidSample("history-offset");
    }
    return timedAsync("sgp-history", () => this.getJson(sgpSummaryUrl(puuid, startIndex), this.token));
  }
}

export async function openSgpHistory(read: (path: string) => Promise<unknown>, getJson: SgpGetJson = fetchSgpJson) {
  const ent = await read("/entitlements/v1/token");
  const token = ent && typeof ent === "object" ? String((ent as { accessToken?: string }).accessToken ?? "") : "";
  if (token.length < 20) return null;
  return new SgpHistory(token, getJson);
}

export function sgpSummaryUrl(puuid: string, startIndex: number): string {
  const count = Math.min(SGP_HISTORY_PAGE, SGP_HISTORY_CAP - startIndex);
  return `${KR_SGP_ORIGIN}/match-history-query/v1/products/lol/player/${encodeURIComponent(puuid)}/SUMMARY?startIndex=${startIndex}&count=${count}`;
}

export function sgpMayhemPage(raw: unknown, startIndex: number): HistoryPage {
  const games = sgpGames(raw);
  return listedMayhemPage(games.map(sgpListRow).filter(row => row !== null), sgpNextIndex(games.length, startIndex));
}

export function sgpMayhemRecord(
  raw: unknown,
  puuid: string,
  startIndex: number,
): { gameIds: number[]; results: MayhemResult[]; nextPage: number | null } {
  const games = sgpGames(raw);
  const jsons = games.flatMap((row) => {
    const json = sgpJson(row);
    return json ? [json] : [];
  });
  const page = listedMayhemPage(jsons, sgpNextIndex(games.length, startIndex));
  return {
    gameIds: page.gameIds,
    nextPage: page.nextPage,
    results: jsons.flatMap((row) => {
      const result = mapMayhemResult(row, puuid);
      return result ? [result] : [];
    }),
  };
}

export function sgpArenaIds(raw: unknown, startIndex: number): { gameIds: number[]; nextPage: number | null } {
  const games = sgpGames(raw);
  return {
    gameIds: games.flatMap((row) => {
      const listed = sgpListRow(row);
      return listed && isArenaQueue(listed.queueId, listed.gameMode) && listed.gameId > 0 ? [listed.gameId] : [];
    }),
    nextPage: sgpNextIndex(games.length, startIndex),
  };
}

function sgpGames(raw: unknown): unknown[] {
  return raw && typeof raw === "object" && Array.isArray((raw as { games?: unknown[] }).games)
    ? (raw as { games: unknown[] }).games
    : [];
}

function sgpNextIndex(gameCount: number, startIndex: number): number | null {
  return gameCount >= SGP_HISTORY_PAGE && startIndex + SGP_HISTORY_PAGE < SGP_HISTORY_CAP
    ? startIndex + SGP_HISTORY_PAGE
    : null;
}

function sgpJson(raw: unknown): LcuGame | null {
  if (!raw || typeof raw !== "object") return null;
  const json = (raw as { json?: unknown }).json;
  return json && typeof json === "object" ? (json as LcuGame) : null;
}

function sgpListRow(raw: unknown): { gameId: number; queueId: number; gameMode: string; gameVersion: string } | null {
  const json = sgpJson(raw);
  if (!json) return null;
  return {
    gameId: Number(json.gameId),
    queueId: Number(json.queueId),
    gameMode: String(json.gameMode ?? ""),
    gameVersion: String(json.gameVersion ?? ""),
  };
}

async function fetchSgpJson(url: string, token: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (response.status === 404) return { games: [] };
  if (!response.ok) throw new Error(`SGP ${response.status}`);
  return response.json();
}

export function isSgpAuthError(error: unknown): boolean {
  return error instanceof Error && (error.message === "SGP 401" || error.message === "SGP 403");
}

export async function trySgpPage(
  sgp: SgpHistory | null,
  puuid: string,
  offset: number,
  refresh: () => Promise<SgpHistory | null>,
): Promise<{ page: HistoryPage | null; sgp: SgpHistory | null }> {
  if (!sgp) return { page: null, sgp: null };
  try {
    return { page: await sgp.page(puuid, offset), sgp };
  } catch (first) {
    if (!isSgpAuthError(first)) {
      if (offset !== 0) throw first;
      return { page: null, sgp: null };
    }
    const next = await refresh();
    if (!next) return { page: null, sgp: null };
    try {
      return { page: await next.page(puuid, offset), sgp: next };
    } catch (retried) {
      if (!isSgpAuthError(retried) && offset !== 0) throw retried;
      return { page: null, sgp: null };
    }
  }
}
