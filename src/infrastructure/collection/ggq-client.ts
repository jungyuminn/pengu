import { comparePatches, versionPatch } from "../../domain/collection-match";

export const GGQ_PAGE_SIZE = 100;
export const GGQ_LINK_START_PAGE = 2;
export const GGQ_LINK_MAX_PAGE = 3;
export const GGQ_KR_ORIGIN = "https://an2.lol.api.ggq.gg";
export const GGQ_FETCH_TIMEOUT_MS = 8000;

export class GqHttpError extends Error {
  constructor(readonly status: number, readonly retryAfterMs = 0) {
    super(`GGQ ${status}`);
  }
}

export function gqRetryable(status: number): boolean {
  return status === 429 || status >= 500;
}

export async function fetchGqMayhemPage(puuid: string, page: number): Promise<unknown[]> {
  const query = new URLSearchParams({
    "queue-id": "2400",
    count: String(GGQ_PAGE_SIZE),
    page: String(page),
    locale: "ko_KR",
  });
  const url = `${GGQ_KR_ORIGIN}/desktop/v1/KR/summoners/${encodeURIComponent(puuid)}/matches?${query}`;
  const response = await fetch(url, {
    headers: { Origin: "https://ggq.gg", Accept: "application/json" },
    signal: AbortSignal.timeout(GGQ_FETCH_TIMEOUT_MS),
  });
  if (response.status === 404) return [];
  if (!response.ok) {
    const retry = Number(response.headers.get("retry-after"));
    throw new GqHttpError(response.status, Number.isFinite(retry) && retry > 0 ? retry * 1000 : 1000);
  }
  const data: unknown = await response.json();
  return Array.isArray(data) ? data : [];
}

export function gqNextPage(rows: unknown[], page: number, latestPatch?: string | null): number | null {
  if (rows.length < GGQ_PAGE_SIZE) return null;
  if (!latestPatch) return page + 1;
  const last = gqRowPatch(rows[rows.length - 1]);
  if (!last || comparePatches(last, latestPatch) < 0) return null;
  return page + 1;
}

export function gqLinkNextPage(rows: unknown[], page: number): number | null {
  if (rows.length < GGQ_PAGE_SIZE || page >= GGQ_LINK_MAX_PAGE) return null;
  return page + 1;
}

function gqRowPatch(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  return versionPatch((raw as { gameVersion?: string }).gameVersion);
}
