import { escapeHtml, pct } from "./format.js";
import {
  championIconUrl,
  itemIconUrl,
  remoteIcon,
  skillIconUrl,
  spellIconUrl,
  type SiteChampionAugment,
  type SiteDetail,
  type SiteNamedIcon,
} from "./stats.js";
import { gradeMark } from "./view.js";

const COLUMNS = [
  ["silver", "실버"],
  ["gold", "골드"],
  ["prismatic", "프리즘"],
] as const;

function img(url: string | null, name: string, size: number): string {
  if (!url) return "";
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" width="${size}" height="${size}" />`;
}

function itemSrc(item: SiteNamedIcon, patch: string): string | null {
  return remoteIcon(item.iconUrl) ?? (item.id ? itemIconUrl(item.id, patch) : null);
}

function spellSrc(item: SiteNamedIcon, patch: string): string | null {
  return remoteIcon(item.iconUrl) ?? (item.id ? spellIconUrl(item.id, patch) : null);
}

function skillOrder(detail: SiteDetail): string {
  const keys = detail.skillOrder.split(/\s*>\s*/).map((key) => key.trim()).filter(Boolean);
  if (!keys.length) return "";
  const byKey = new Map(detail.skills.map((skill) => [String(skill.key ?? "").toUpperCase(), skill]));
  const arrow = `<span class="skill-arrow" aria-hidden="true"></span>`;
  return `<span class="hero-skill">${keys.map((key) => {
    const skill = byKey.get(key.toUpperCase());
    const src = remoteIcon(skill?.iconUrl) ?? (detail.key ? skillIconUrl(detail.key, key) : null);
    return `<span class="skill-icon">${img(src, skill?.name || key, 28)}<span class="skill-key">${escapeHtml(key)}</span></span>`;
  }).join(arrow)}</span>`;
}

function coreItems(detail: SiteDetail, patch: string): string {
  if (!detail.coreItems.length) return "";
  const cards = detail.coreItems.map((item) => {
    const src = itemSrc(item, patch);
    const name = escapeHtml(item.name || (item.id != null ? String(item.id) : ""));
    return `<div class="icon-card">${img(src, item.name, 36)}<span>${name || "-"}</span></div>`;
  }).join("");
  return `<section class="section"><h3>코어 아이템</h3><div class="icons">${cards}</div></section>`;
}

function augmentRow(row: SiteChampionAugment): string {
  return `<div class="aug-row">
    ${img(remoteIcon(row.iconUrl), row.name, 32)}
    <span class="name">${escapeHtml(row.name)}</span>
    <span class="rates"><span>승률 ${pct(row.winRate)}</span><span>픽률 ${pct(row.pickRate, 2)}</span></span>
    ${gradeMark(row.grade)}
  </div>`;
}

function augmentSections(detail: SiteDetail): string {
  if (!detail.augments.length) return "";
  return `<section class="section"><div class="rarity-grid">${COLUMNS.map(([rarity, title]) => {
    const rows = detail.augments.filter((row) => row.rarity === rarity).slice(0, 10);
    const body = rows.length ? rows.map(augmentRow).join("") : `<p class="empty">-</p>`;
    return `<div class="rarity-col ${rarity}"><h3>${title}</h3><div class="aug-list">${body}</div></div>`;
  }).join("")}</div></section>`;
}

export function championDetail(detail: SiteDetail, patch: string, rank: number | null): string {
  const spells = detail.summoners
    .map((item) => img(spellSrc(item, patch), item.name || String(item.id ?? ""), 28))
    .join("");
  return `<article class="detail-card">
    <header class="hero">
      <span class="hero-portrait">
        ${img(championIconUrl(detail, patch), detail.name, 64)}
        ${gradeMark(detail.grade)}
      </span>
      <div>
        <h2>${escapeHtml(detail.name)}</h2>
        <div class="hero-meta">${skillOrder(detail)}${spells ? `<span class="hero-spells">${spells}</span>` : ""}</div>
      </div>
    </header>
    <dl class="stats">
      <div class="stat"><dt>순위</dt><dd>${rank == null ? "-" : `${rank}위`}</dd></div>
      <div class="stat"><dt>승률</dt><dd>${pct(detail.winRate)}</dd></div>
      <div class="stat"><dt>픽률</dt><dd>${pct(detail.pickRate, 2)}</dd></div>
    </dl>
    ${augmentSections(detail)}
    ${coreItems(detail, patch)}
  </article>`;
}
