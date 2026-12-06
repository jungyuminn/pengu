import { t } from "./copy.js";
import { localeTag } from "./locale.js";
import type { MmrIndex } from "./mmr-data.js";
import { challengerSize, normalizeRiotId } from "./mmr.js";

export interface ChallengerRow {
  rank: number;
  score: number;
  games: number;
  wins: number;
  id?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function parseChallengerBoard(value: unknown): ChallengerRow[] {
  if (!Array.isArray(value) || value.length > challengerSize) throw new Error("Invalid Challenger board");
  return value.map((row, index) => {
    if (!isObject(row) || row.rank !== index + 1 || !isCount(row.score) || !isCount(row.games)
        || !isCount(row.wins) || row.wins > row.games) {
      throw new Error("Invalid Challenger row");
    }
    const id = row.id;
    if (id === undefined) return { rank: row.rank, score: row.score, games: row.games, wins: row.wins };
    if (typeof id !== "string" || !normalizeRiotId(id) || /^[a-f0-9]{64}$/.test(id)) {
      throw new Error("Invalid Challenger name");
    }
    return { rank: row.rank, score: row.score, games: row.games, wins: row.wins, id };
  });
}

export async function fetchChallenger(index: MmrIndex, signal?: AbortSignal): Promise<ChallengerRow[]> {
  const response = await fetch(`/mmr-data/s${index.season}/${index.generation}/challenger.json`, {
    mode: "same-origin", redirect: "error", cache: "no-cache", signal,
  });
  if (!response.ok) throw new Error(`Challenger board: ${response.status}`);
  return parseChallengerBoard(await response.json());
}

export function paintChallenger(
  list: HTMLOListElement, title: HTMLElement, rows: ChallengerRow[] | null, current?: string | null,
) {
  const number = new Intl.NumberFormat(localeTag());
  title.textContent = t("mmr.challenger", { n: challengerSize });
  list.replaceChildren();
  if (rows === null) {
    const empty = document.createElement("li");
    empty.className = "mmr-ladder-empty";
    empty.textContent = t("mmr.boardLoading");
    list.append(empty);
    return;
  }
  const key = current ? normalizeRiotId(current) : null;
  for (const row of rows) {
    const item = document.createElement("li");
    const rank = document.createElement("span");
    const who = document.createElement(row.id ? "button" : "span");
    const score = document.createElement("span");
    rank.className = "mmr-ladder-rank";
    rank.textContent = String(row.rank);
    who.className = row.id ? "mmr-ladder-name" : "mmr-ladder-name mmr-ladder-anon";
    who.textContent = row.id ?? t("mmr.unnamed");
    if (row.id) {
      who.setAttribute("type", "button");
      (who as HTMLButtonElement).value = row.id;
    }
    score.className = "mmr-ladder-score";
    score.textContent = t("mmr.ladderLine", {
      score: number.format(row.score),
      wins: number.format(row.wins),
      losses: number.format(row.games - row.wins),
    });
    if (key && row.id && normalizeRiotId(row.id) === key) item.classList.add("mmr-current");
    item.append(rank, who, score);
    list.append(item);
  }
}
