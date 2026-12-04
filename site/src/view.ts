import { championSearchText, matchesChampionSearch } from "./champion-search.js";
import { escapeHtml, statsHeadline } from "./format.js";
import { championIconUrl, type Grade, type SiteChampion, type SiteStats } from "./stats.js";

export function gradeMark(grade: Grade): string {
  const n = grade === "S" ? 1 : grade === "A" ? 2 : grade === "B" ? 3 : grade === "C" ? 4 : 5;
  return `<span class="tier-mark t${n}" aria-label="${grade}"><span>${grade}</span></span>`;
}

export function searchText(champion: SiteChampion): string {
  return championSearchText(champion);
}

export function matchesQuery(champion: SiteChampion, query: string): boolean {
  return matchesChampionSearch(championSearchText(champion), query);
}

export function championRow(champion: SiteChampion, rank: number, selected: number | null, patch = ""): string {
  const name = escapeHtml(champion.names.ko || champion.names.en);
  const on = champion.id === selected ? " active" : "";
  return `<li>
    <button type="button" class="champ-row${on}" data-id="${champion.id}">
      <span class="rank">${rank}</span>
      <span class="champ-col">
        <img src="${escapeHtml(championIconUrl(champion, patch))}" alt="" width="28" height="28" loading="lazy" decoding="async" />
        <span class="name">${name}</span>
      </span>
      ${gradeMark(champion.grade)}
    </button>
  </li>`;
}

export function bannerTrack(champions: SiteChampion[], patch = ""): string {
  const faces = champions.filter((row) => row.grade === "S" || row.grade === "A").slice(0, 18);
  if (faces.length === 0) return "";
  const set = faces
    .map((row) => {
      const name = escapeHtml(row.names.ko || row.names.en);
      return `<img src="${escapeHtml(championIconUrl(row, patch))}" alt="" width="112" height="112" data-name="${name}" decoding="async" />`;
    })
    .join("");
  return `<div class="stage-set">${set}</div><div class="stage-set" aria-hidden="true">${set}</div>`;
}

export function renderStats(
  stats: SiteStats,
  champions: SiteChampion[],
  query: string,
  selected: number | null,
): { count: string; note: string; list: string; listCount: string; banner: string } {
  const ranks = new Map(champions.map((row, index) => [row.id, index + 1]));
  const visible = champions.filter((row) => matchesQuery(row, query));
  const headline = statsHeadline(stats.patch, stats.games);
  return {
    count: headline.count,
    note: headline.note,
    list: visible.map((row) => championRow(row, ranks.get(row.id) ?? 0, selected, stats.patch)).join(""),
    listCount: query ? `${visible.length} / ${champions.length}` : `${champions.length} 챔피언`,
    banner: bannerTrack(champions, stats.patch),
  };
}
