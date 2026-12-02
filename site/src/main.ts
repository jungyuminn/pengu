import { augmentBoard } from "./augments.js";
import { countUp } from "./count-up.js";
import { championDetail } from "./detail.js";
import {
  DOWNLOADS,
  loadDetails,
  loadStats,
  sortChampions,
  type SiteChampion,
  type SiteDetail,
  type SiteStats,
} from "./stats.js";
import { syncedLabel } from "./format.js";
import { bindTheme } from "./theme.js";
import { renderStats } from "./view.js";

const count = document.querySelector("#count");
const synced = document.querySelector("#synced");
const list = document.querySelector("#tierList");
const strip = document.querySelector("#sStrip");
const listCount = document.querySelector("#listCount");
const search = document.querySelector("#championSearch");
const augSearch = document.querySelector("#augmentSearch");
const status = document.querySelector("#status");
const augBoard = document.querySelector("#augBoard");
const detailPane = document.querySelector("#detail");
const banner = document.querySelector("#banner");
const tabs = document.querySelectorAll("[data-tab]");

let snapshot: SiteStats | null = null;
let champions: SiteChampion[] = [];
let details: Map<number, SiteDetail> | null = null;
let detailsLoading: Promise<Map<number, SiteDetail>> | null = null;
let selected: number | null = null;
let bannerReady = false;
let counted = false;

function queryOf(el: Element | null): string {
  return el instanceof HTMLInputElement ? el.value : "";
}

function paint(): void {
  if (!snapshot || !count || !list || !strip || !listCount) return;
  const view = renderStats(snapshot, champions, queryOf(search), selected);
  if (!counted && count instanceof HTMLElement) {
    counted = true;
    countUp(count, view.count);
  } else if (count instanceof HTMLElement && count.dataset.counting !== "1") {
    count.textContent = view.count;
  }
  if (synced) synced.textContent = syncedLabel(snapshot.syncedAt);
  list.innerHTML = view.list;
  strip.innerHTML = view.strip;
  listCount.textContent = view.listCount;
  if (banner && !bannerReady && view.banner) {
    banner.innerHTML = view.banner;
    bannerReady = true;
  }
  paintAugments();
}

function paintAugments(): void {
  if (!snapshot || !augBoard) return;
  if (document.querySelector("#augments")?.hasAttribute("hidden")) return;
  augBoard.innerHTML = augmentBoard(snapshot.augments, queryOf(augSearch));
}

function showTab(id: "tiers" | "augments"): void {
  tabs.forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.getAttribute("data-tab") === id));
  });
  document.querySelector("#tiers")?.toggleAttribute("hidden", id !== "tiers");
  document.querySelector("#augments")?.toggleAttribute("hidden", id !== "augments");
  document.querySelector("#detail")?.toggleAttribute("hidden", id !== "tiers" || selected == null);
  if (id === "augments") paintAugments();
}

function applyHash(): void {
  const hash = location.hash.replace(/^#/, "");
  if (hash === "augments") {
    showTab("augments");
    return;
  }
  const champ = /^c-(\d+)$/.exec(hash);
  if (champ) {
    void openChampion(Number(champ[1]));
    return;
  }
  showTab("tiers");
}

async function detailsMap(): Promise<Map<number, SiteDetail>> {
  if (details) return details;
  detailsLoading ??= loadDetails().then((map) => {
    details = map;
    return map;
  });
  return detailsLoading;
}

async function openChampion(id: number): Promise<void> {
  selected = id;
  showTab("tiers");
  paint();
  if (!(detailPane instanceof HTMLElement)) return;
  detailPane.hidden = false;
  detailPane.innerHTML = `<p class="empty">상세를 불러오는 중...</p>`;
  try {
    const map = await detailsMap();
    if (selected !== id) return;
    const detail = map.get(id);
    const rank = champions.findIndex((row) => row.id === id);
    detailPane.innerHTML = detail && snapshot
      ? championDetail(detail, snapshot.patch, rank >= 0 ? rank + 1 : null)
      : `<p class="empty">이 챔피언 상세가 없습니다.</p>`;
    const card = detailPane.querySelector(".detail-card");
    card?.classList.add("detail-enter");
  } catch {
    if (selected === id) detailPane.innerHTML = `<p class="empty">상세를 불러오지 못했습니다.</p>`;
  }
}

function setupDownload(id: "downloadWin" | "downloadMac", pack: { url: string; label: string }): void {
  const download = document.querySelector(`#${id}`);
  if (!(download instanceof HTMLAnchorElement)) return;
  const state = document.querySelector(`#${id} .dl-state`);
  if (!pack.url) {
    download.removeAttribute("href");
    download.setAttribute("aria-disabled", "true");
    download.classList.add("is-off");
    if (state) state.textContent = "다운로드";
    return;
  }
  download.href = pack.url;
  download.removeAttribute("aria-disabled");
  download.classList.remove("is-off");
  if (state) state.textContent = "다운로드";
}

function idFrom(target: EventTarget | null): number | null {
  if (!(target instanceof Element)) return null;
  const hit = target.closest("[data-id]");
  const id = Number(hit instanceof HTMLElement ? hit.dataset.id : NaN);
  return Number.isInteger(id) ? id : null;
}

async function start(): Promise<void> {
  bindTheme();
  setupDownload("downloadWin", DOWNLOADS.windows);
  setupDownload("downloadMac", DOWNLOADS.mac);
  try {
    snapshot = await loadStats();
    champions = sortChampions(snapshot.champions);
    if (status) status.textContent = "";
    paint();
    applyHash();
  } catch {
    if (count) count.textContent = "불러오지 못함";
    if (status) status.textContent = "pengu-stats.pages.dev에 연결하지 못했습니다.";
  }
}

search?.addEventListener("input", paint);
augSearch?.addEventListener("input", paint);
document.addEventListener("click", (event) => {
  const tab = event.target instanceof Element ? event.target.closest("[data-tab]") : null;
  if (tab instanceof HTMLElement && (tab.dataset.tab === "tiers" || tab.dataset.tab === "augments")) {
    history.replaceState(null, "", `#${tab.dataset.tab}`);
    showTab(tab.dataset.tab);
    return;
  }
  const id = idFrom(event.target);
  if (id != null) {
    history.replaceState(null, "", `#c-${id}`);
    void openChampion(id);
  }
});
window.addEventListener("hashchange", applyHash);
void start();
