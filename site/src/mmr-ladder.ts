import { displayRank, t } from "./copy.js";
import { localeTag } from "./locale.js";
import type { MmrIndex } from "./mmr-data.js";
import { challengerSize, normalizeRiotId, profileIconUrl, rankedEmblemUrl } from "./mmr.js";

export const CHALLENGER_PAGE_SIZE = 50;

export interface ChallengerRow {
  rank: number;
  score: number;
  games: number;
  wins: number;
  id?: string;
  icon?: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseIcon(value: unknown): { icon: number } | Record<string, never> {
  if (value === undefined) return {};
  if (!isCount(value)) throw new Error("Invalid Challenger icon");
  return { icon: value };
}

export function parseChallengerBoard(value: unknown): ChallengerRow[] {
  if (!Array.isArray(value) || value.length > challengerSize) throw new Error("Invalid Challenger board");
  return value.map((row, index) => {
    if (!isObject(row) || row.rank !== index + 1 || !isCount(row.score) || !isCount(row.games)
        || !isCount(row.wins) || row.wins > row.games) {
      throw new Error("Invalid Challenger row");
    }
    const icon = parseIcon(row.icon);
    const id = row.id;
    if (id === undefined) return { rank: row.rank, score: row.score, games: row.games, wins: row.wins, ...icon };
    if (typeof id !== "string" || !normalizeRiotId(id) || /^[a-f0-9]{64}$/.test(id)) {
      throw new Error("Invalid Challenger name");
    }
    return { rank: row.rank, score: row.score, games: row.games, wins: row.wins, id, ...icon };
  });
}

export async function fetchChallenger(index: MmrIndex, signal?: AbortSignal): Promise<ChallengerRow[]> {
  const response = await fetch(`/mmr-data/s${index.season}/${index.generation}/challenger.json`, {
    mode: "same-origin", redirect: "error", cache: "no-cache", signal,
  });
  if (!response.ok) throw new Error(`Challenger board: ${response.status}`);
  return parseChallengerBoard(await response.json());
}

export function challengerPageCount(length: number): number {
  return Math.max(1, Math.ceil(length / CHALLENGER_PAGE_SIZE));
}

export function challengerPageForRank(rank: number): number {
  return Math.max(1, Math.ceil(rank / CHALLENGER_PAGE_SIZE));
}

export function sliceChallengerPage(rows: ChallengerRow[], page: number) {
  const pages = challengerPageCount(rows.length);
  const safe = Math.min(Math.max(1, page), pages);
  const start = (safe - 1) * CHALLENGER_PAGE_SIZE;
  return { page: safe, pages, rows: rows.slice(start, start + CHALLENGER_PAGE_SIZE) };
}

export function paintChallengerPager(nav: HTMLElement, page: number, pages: number) {
  nav.replaceChildren();
  nav.hidden = pages <= 1;
  if (pages <= 1) return;
  nav.setAttribute("aria-label", t("mmr.pager"));
  const add = (target: number, text: string, current = false) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = String(target);
    button.textContent = text;
    if (current) button.setAttribute("aria-current", "page");
    button.disabled = target < 1 || target > pages;
    nav.append(button);
  };
  add(page - 1, t("mmr.pagePrev"));
  for (let i = 1; i <= pages; i++) add(i, String(i), i === page);
  add(page + 1, t("mmr.pageNext"));
}

export function fillRankMark(host: HTMLElement, rank: string, size = 28): void {
  host.replaceChildren();
  appendRankEmblem(host, rank, size);
  host.append(displayRank(rank));
}

function appendRankEmblem(host: HTMLElement, rank: string, size: number): void {
  const url = rankedEmblemUrl(rank);
  if (!url) return;
  const img = document.createElement("img");
  img.className = "mmr-tier-mark";
  img.src = url;
  img.alt = "";
  img.width = size;
  img.height = size;
  img.decoding = "async";
  host.append(img);
}

export function paintChallenger(
  list: HTMLOListElement, title: HTMLElement, rows: ChallengerRow[] | null, current?: string | null,
  page = 1,
) {
  const number = new Intl.NumberFormat(localeTag());
  title.textContent = t("mmr.challenger", { n: challengerSize });
  list.replaceChildren();
  if (rows === null) {
    const empty = document.createElement("li");
    empty.className = "mmr-ladder-empty";
    empty.textContent = t("mmr.boardLoading");
    list.append(empty);
    return 1;
  }
  const slice = sliceChallengerPage(rows, page);
  const key = current ? normalizeRiotId(current) : null;
  for (const row of slice.rows) {
    const item = document.createElement("li");
    const hit = document.createElement(row.id ? "button" : "div");
    const rank = document.createElement("span");
    const mark = document.createElement(row.icon != null ? "img" : "span");
    const who = document.createElement("span");
    const score = document.createElement("span");
    hit.className = "mmr-ladder-row";
    rank.className = "mmr-ladder-rank";
    rank.textContent = String(row.rank);
    mark.className = "mmr-ladder-icon";
    const url = profileIconUrl(row.icon);
    if (mark instanceof HTMLImageElement && url) {
      mark.src = url;
      mark.alt = "";
      mark.width = 32;
      mark.height = 32;
      mark.decoding = "async";
      mark.onerror = () => { mark.removeAttribute("src"); };
    }
    who.className = row.id ? "mmr-ladder-name" : "mmr-ladder-name mmr-ladder-anon";
    who.textContent = row.id ?? t("mmr.unnamed");
    if (row.id) {
      hit.setAttribute("type", "button");
      (hit as HTMLButtonElement).value = row.id;
    }
    score.className = "mmr-ladder-score";
    score.textContent = t("mmr.ladderLine", {
      score: number.format(row.score),
      wins: number.format(row.wins),
      losses: number.format(row.games - row.wins),
    });
    if (key && row.id && normalizeRiotId(row.id) === key) item.classList.add("mmr-current");
    hit.append(rank, mark, who, score);
    item.append(hit);
    list.append(item);
  }
  return slice.page;
}
