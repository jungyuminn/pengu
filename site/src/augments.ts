import { augmentNumericId, lookupText } from "./augment-texts.js";
import { choseong, escapeHtml, normalizeSearch, tipAttrs } from "./format.js";
import { gradeRows } from "./grade-rows.js";
import { localizedName } from "./locale.js";
import { sortByScore, type SiteAugment } from "./stats.js";

export function augmentSearchText(row: SiteAugment): string {
  return normalizeSearch([row.names.ko, row.names.en, row.id, choseong(row.names.ko)].join("|"));
}

export function matchesAugment(row: SiteAugment, query: string): boolean {
  const needle = normalizeSearch(query);
  if (!needle) return true;
  return augmentSearchText(row).includes(needle);
}

export function augmentChip(row: SiteAugment, texts: Map<number, string> = new Map()): string {
  const rawName = localizedName(row.names);
  const name = escapeHtml(rawName);
  const icon = row.iconUrl && /^https?:\/\//i.test(row.iconUrl)
    ? `<img src="${escapeHtml(row.iconUrl)}" alt="" width="40" height="40" loading="lazy" />`
    : "";
  const description = lookupText(augmentNumericId(row), null, texts);
  return `<div class="grade-chip"${tipAttrs(rawName, description, "augment", { icon: row.iconUrl })}>
    ${icon}
    <span class="name">${name}</span>
  </div>`;
}

export function augmentBoard(augments: SiteAugment[], query = "", texts: Map<number, string> = new Map()): string {
  const visible = sortByScore(augments.filter((row) => matchesAugment(row, query)));
  return gradeRows(visible, (row) => row.grade, (row) => augmentChip(row, texts));
}
