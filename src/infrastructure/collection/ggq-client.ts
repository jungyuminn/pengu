export const GGQ_PAGE_SIZE = 100;
export const GGQ_KR_ORIGIN = "https://an2.lol.api.ggq.gg";

export class GqHttpError extends Error {
  constructor(readonly status: number, readonly retryAfterMs = 0) {
    super(`GGQ ${status}`);
  }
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
  });
  if (response.status === 404) return [];
  if (!response.ok) {
    const retry = Number(response.headers.get("retry-after"));
    throw new GqHttpError(response.status, Number.isFinite(retry) && retry > 0 ? retry * 1000 : 1000);
  }
  const data: unknown = await response.json();
  return Array.isArray(data) ? data : [];
}

export function gqNextPage(rows: unknown[], page: number): number | null {
  return rows.length >= GGQ_PAGE_SIZE ? page + 1 : null;
}
