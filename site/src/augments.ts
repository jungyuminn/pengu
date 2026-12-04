import { augmentNumericId, lookupText } from "./augment-texts.js";
import { choseong, escapeHtml, normalizeSearch, pct, tipAttr } from "./format.js";
import { pinCdragonUrl, sortByScore, type Rarity, type SiteAugment } from "./stats.js";
import { gradeMark } from "./view.js";

const COLUMNS: Array<[Rarity, string]> = [
  ["silver", "실버"],
  ["gold", "골드"],
  ["prismatic", "프리즘"],
];

export function augmentSearchText(row: SiteAugment): string {
  return normalizeSearch([row.names.ko, row.names.en, row.id, choseong(row.names.ko)].join("|"));
}

export function matchesAugment(row: SiteAugment, query: string): boolean {
  const needle = normalizeSearch(query);
  if (!needle) return true;
  return augmentSearchText(row).includes(needle);
}

export function augmentRow(row: SiteAugment, texts: Map<number, string> = new Map()): string {
  const name = escapeHtml(row.names.ko || row.names.en);
  const icon = row.iconUrl && /^https?:\/\//i.test(row.iconUrl)
    ? `<img src="${escapeHtml(row.iconUrl)}" alt="" width="32" height="32" loading="lazy" />`
    : "";
  const description = lookupText(augmentNumericId(row), null, texts);
  return `<div class="aug-row"${tipAttr(description)}>
    ${icon}
    <span class="name">${name}</span>
    <span class="rates"><span>승률 ${pct(row.winRate)}</span><span>픽률 ${pct(row.pickRate, 2)}</span></span>
    ${gradeMark(row.grade)}
  </div>`;
}

export function augmentBoard(augments: SiteAugment[], query: string, texts: Map<number, string> = new Map()): string {
  const visible = sortByScore(augments.filter((row) => matchesAugment(row, query)));
  return COLUMNS.map(([rarity, title]) => {
    const rows = visible.filter((row) => row.rarity === rarity);
    const body = rows.length ? rows.map((row) => augmentRow(row, texts)).join("") : `<p class="empty">-</p>`;
    return `<div class="rarity-col ${rarity}">
      <h3>${title} <em>${rows.length}</em></h3>
      <div class="aug-list">${body}</div>
    </div>`;
  }).join("");
}
