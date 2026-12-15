import { augmentNumericId, lookupText } from "./augment-texts.js";
import { t } from "./copy.js";
import { appearancesLabel, escapeHtml, inferredSample, pct, tipAttrs, wrTone } from "./format.js";
import { emptyItemCatalog, itemLabel, type ItemCatalog } from "./items.js";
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

export interface DetailTips {
  items?: ItemCatalog;
  augments?: Map<number, string>;
  augmentNames?: Map<number, string>;
  name?: string;
  sample?: number | null;
  games?: number | null;
  currentPatch?: string;
}

function rarityColumns(): [string, string][] {
  return [
    ["silver", t("rarity.silver")],
    ["gold", t("rarity.gold")],
    ["prismatic", t("rarity.prismatic")],
  ];
}

function shownBuildLabel(label: string | undefined): string {
  return label === "AD 평타" ? "AD" : (label ?? "");
}

function img(url: string | null, name: string, size: number): string {
  if (!url) return "";
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" width="${size}" height="${size}" />`;
}

function itemSrc(item: SiteNamedIcon, patch: string, current = ""): string | null {
  return remoteIcon(item.iconUrl, patch, current) ?? (item.id ? itemIconUrl(item.id, patch) : null);
}

function spellSrc(item: SiteNamedIcon, patch: string, current = ""): string | null {
  return remoteIcon(item.iconUrl, patch, current) ?? (item.id ? spellIconUrl(item.id, patch) : null);
}

function skillOrder(detail: SiteDetail, patch: string, current = ""): string {
  const keys = detail.skillOrder.split(/\s*>\s*/).map((key) => key.trim()).filter(Boolean);
  if (!keys.length) return "";
  const byKey = new Map(detail.skills.map((skill) => [String(skill.key ?? "").toUpperCase(), skill]));
  const arrow = `<span class="skill-arrow" aria-hidden="true"></span>`;
  return `<span class="hero-skill">${keys.map((key) => {
    const skill = byKey.get(key.toUpperCase());
    const src = remoteIcon(skill?.iconUrl, patch, current) ?? (detail.key ? skillIconUrl(detail.key, key, patch, current) : null);
    return `<span class="skill-icon">${img(src, skill?.name || key, 28)}<span class="skill-key">${escapeHtml(key)}</span></span>`;
  }).join(arrow)}</span>`;
}

function coreItems(detail: SiteDetail, patch: string, items: ItemCatalog, current = ""): string {
  const builds = (detail.itemBuilds ?? []).filter((row) => row.items.length || Number.isFinite(row.winRate));
  const rows = builds.length
    ? builds
    : detail.coreItems.length
      ? [{ id: detail.coreItems[0]?.id ?? 0, items: detail.coreItems, sample: 0 }]
      : [];
  if (!rows.length) return "";
  const many = rows.length > 1;
  const cards = (group: SiteNamedIcon[]) => group.map((item) => {
    const name = itemLabel(item, items.names);
    const description = (item.id != null ? items.texts.get(item.id) : undefined) || item.description || "";
    const src = itemSrc(item, patch, current);
    const gold = item.id != null ? items.golds?.get(item.id) : undefined;
    return `<div class="build-item"${tipAttrs(name, description, "item", { gold, icon: src })}>${img(src, name, 40)}</div>`;
  }).join("");
  const list = rows.map((build) => {
    const title = shownBuildLabel(build.label) || (many
      ? itemLabel(build.items.find((item) => item.id === build.id) ?? build.items[0] ?? { name: "" }, items.names) || t("detail.core")
      : t("detail.core"));
    const rates = build.pickRate != null && build.winRate != null
      ? `<span class="build-rates"><span>${t("detail.winRate")} <b class="wr-${wrTone(build.winRate)}">${pct(build.winRate, 2)}</b></span><span>${t("detail.pickRate")} ${pct(build.pickRate, 2)}</span></span>`
      : "";
    const body = build.items.length
      ? `<div class="build-items">${cards(build.items)}</div>`
      : `<p class="build-empty">${t("detail.noCombo")}</p>`;
    return `<article class="build-block"><header class="build-head"><span class="build-label">${escapeHtml(title)}</span>${rates}</header>${body}</article>`;
  }).join("");
  return `<section class="section"><div class="build-panel">${list}</div></section>`;
}

function augmentRow(
  row: SiteChampionAugment,
  texts: Map<number, string>,
  names: Map<number, string>,
  patch: string,
  current = "",
): string {
  const description = lookupText(augmentNumericId(row), row.description, texts);
  const id = augmentNumericId(row);
  const name = (id != null ? names.get(id) : undefined) || row.name;
  const src = remoteIcon(row.iconUrl, patch, current);
  return `<div class="aug-row"${tipAttrs(name, description, "augment", { icon: src })}>
    ${img(src, name, 32)}
    <span class="name">${escapeHtml(name)}</span>
    <span class="rates"><span>${t("detail.win")} ${pct(row.winRate)}</span><span>${t("detail.pick")} ${pct(row.pickRate, 2)}</span></span>
    ${gradeMark(row.grade)}
  </div>`;
}

function augmentSections(
  detail: SiteDetail,
  texts: Map<number, string>,
  names: Map<number, string>,
  patch: string,
  current = "",
): string {
  if (!detail.augments.length) return "";
  return `<section class="section"><div class="rarity-grid">${rarityColumns().map(([rarity, title]) => {
    const rows = detail.augments.filter((row) => row.rarity === rarity).slice(0, 10);
    const body = rows.length ? rows.map((row) => augmentRow(row, texts, names, patch, current)).join("") : `<p class="empty">-</p>`;
    return `<div class="rarity-col ${rarity}"><h3>${title}</h3><div class="aug-list">${body}</div></div>`;
  }).join("")}</div></section>`;
}

function pickSample(detail: SiteDetail, tips: DetailTips): string {
  return appearancesLabel(inferredSample(tips.sample ?? detail.sample, detail.pickRate, tips.games)) || "-";
}

export function emptyDetail(): string {
  return `<div class="detail-idle">
    <img class="detail-idle-mark" src="./select_image.gif" alt="" />
  </div>`;
}

export function championDetail(
  detail: SiteDetail,
  patch: string,
  rank: number | null,
  tips: DetailTips = {},
  enter = true,
): string {
  const current = tips.currentPatch ?? "";
  const spells = detail.summoners
    .map((item) => img(spellSrc(item, patch, current), item.name || String(item.id ?? ""), 28))
    .join("");
  const name = tips.name || detail.name;
  return `<article class="detail-card${enter ? " detail-enter" : ""}">
    <header class="hero">
      <span class="hero-portrait">
        ${img(championIconUrl(detail, patch), name, 64)}
        ${gradeMark(detail.grade)}
      </span>
      <div>
        <h2>${escapeHtml(name)}</h2>
        <div class="hero-meta">${skillOrder(detail, patch, current)}${spells ? `<span class="hero-spells">${spells}</span>` : ""}</div>
      </div>
    </header>
    <dl class="stats">
      <div class="stat"><dt>${t("detail.rank")}</dt><dd>${rank == null ? "-" : t("detail.rankValue", { n: rank })}</dd></div>
      <div class="stat"><dt>${t("detail.win")}</dt><dd>${pct(detail.winRate)}</dd></div>
      <div class="stat"><dt>${t("detail.pick")}</dt><dd>${pct(detail.pickRate, 2)}</dd></div>
      <div class="stat"><dt>${t("detail.sample")}</dt><dd>${pickSample(detail, tips)}</dd></div>
    </dl>
    ${augmentSections(detail, tips.augments ?? new Map(), tips.augmentNames ?? new Map(), patch, current)}
    ${coreItems(detail, patch, tips.items ?? emptyItemCatalog(), current)}
  </article>`;
}
