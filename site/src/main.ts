import { loadAugmentTexts } from "./augment-texts.js";
import { augmentBoard } from "./augments.js";
import { countUp } from "./count-up.js";
import { championDetail, emptyDetail } from "./detail.js";
import { bindDownloads } from "./download.js";
import { bindOverlayDemo } from "./overlay-demo.js";
import { emptyItemCatalog, loadItemCatalog, type ItemCatalog } from "./items.js";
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
import { bindHoverTips } from "./tooltip.js";
import { renderStats } from "./view.js";

const count = document.querySelector("#count");
const synced = document.querySelector("#synced");
const list = document.querySelector("#tierList");
const search = document.querySelector("#championSearch");
const augSearch = document.querySelector("#augmentSearch");
const status = document.querySelector("#status");
const augBoard = document.querySelector("#augBoard");
const detailPane = document.querySelector("#detail");
const banner = document.querySelector("#banner");
let snapshot: SiteStats | null = null;
let champions: SiteChampion[] = [];
let details: Map<number, SiteDetail> | null = null;
let detailsLoading: Promise<Map<number, SiteDetail>> | null = null;
let itemCatalog = emptyItemCatalog();
let augmentTexts = new Map<number, string>();
let selected: number | null = null;
let bannerReady = false;
let counted = false;
let listQuery: string | null = null;

function queryOf(el: Element | null): string {
  return el instanceof HTMLInputElement ? el.value : "";
}

function paint(): void {
  if (!snapshot || !count || !list) return;
  const view = renderStats(snapshot, champions, queryOf(search), selected);
  if (!counted && count instanceof HTMLElement) {
    counted = true;
    countUp(count, view.count);
  } else if (count instanceof HTMLElement && count.dataset.counting !== "1") {
    count.textContent = view.count;
  }
  if (synced) synced.textContent = syncedLabel(snapshot.syncedAt);
  paintList(view.list, queryOf(search));
  if (banner && !bannerReady && view.banner) {
    banner.innerHTML = view.banner;
    bannerReady = true;
  }
  paintAugments();
}

function paintList(html: string, query: string): void {
  if (!list) return;
  if (listQuery === query && list.querySelector(".champ-row")) {
    Array.from(list.querySelectorAll(".champ-row")).forEach((row) => {
      if (!(row instanceof HTMLElement)) return;
      row.classList.toggle("active", Number(row.dataset.id) === selected);
    });
    return;
  }
  listQuery = query;
  list.innerHTML = html;
}

function paintAugments(): void {
  if (!snapshot || !augBoard) return;
  if (document.querySelector("#augments")?.hasAttribute("hidden")) return;
  augBoard.innerHTML = augmentBoard(snapshot.augments, queryOf(augSearch), augmentTexts);
}

function showIdleDetail(): void {
  if (!(detailPane instanceof HTMLElement) || selected != null) return;
  detailPane.hidden = false;
  if (!detailPane.querySelector(".detail-idle")) detailPane.innerHTML = emptyDetail();
}

function showTab(id: "tiers" | "augments"): void {
  document.querySelector("#tiers")?.toggleAttribute("hidden", id !== "tiers");
  document.querySelector("#augments")?.toggleAttribute("hidden", id !== "augments");
  document.querySelector("#detail")?.toggleAttribute("hidden", id !== "tiers");
  if (id === "tiers") showIdleDetail();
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
  selected = null;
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

function paintChampion(id: number, map: Map<number, SiteDetail>, enter = true): void {
  if (!(detailPane instanceof HTMLElement) || !snapshot) return;
  const detail = map.get(id);
  const rank = champions.findIndex((row) => row.id === id);
  const champ = champions[rank] ?? champions.find((row) => row.id === id);
  detailPane.innerHTML = detail
    ? championDetail(
        detail,
        snapshot.patch,
        rank >= 0 ? rank + 1 : null,
        {
          items: itemCatalog,
          augments: augmentTexts,
          sample: detail.sample ?? champ?.sample,
          games: snapshot.games,
        },
        enter,
      )
    : `<p class="empty">이 챔피언 상세가 없습니다.</p>`;
}

function hydrateDetail(): void {
  if (selected == null || !details) return;
  paintChampion(selected, details, false);
}

async function openChampion(id: number): Promise<void> {
  selected = id;
  showTab("tiers");
  paint();
  if (!(detailPane instanceof HTMLElement)) return;
  detailPane.hidden = false;
  if (details) {
    paintChampion(id, details);
    return;
  }
  detailPane.innerHTML = `<p class="empty">상세를 불러오는 중...</p>`;
  try {
    const map = await detailsMap();
    if (selected !== id) return;
    paintChampion(id, map);
  } catch {
    if (selected === id) detailPane.innerHTML = `<p class="empty">상세를 불러오지 못했습니다.</p>`;
  }
}

function bounceChamp(target: EventTarget | null): void {
  if (!(target instanceof Element)) return;
  const row = target.closest(".champ-row");
  if (!(row instanceof HTMLElement)) return;
  row.classList.remove("is-bounce");
  void row.offsetWidth;
  row.classList.add("is-bounce");
  const done = (event: AnimationEvent) => {
    if (event.animationName !== "champ-bounce") return;
    row.classList.remove("is-bounce");
    row.removeEventListener("animationend", done);
  };
  row.addEventListener("animationend", done);
}

function idFrom(target: EventTarget | null): number | null {
  if (!(target instanceof Element)) return null;
  const hit = target.closest("[data-id]");
  const id = Number(hit instanceof HTMLElement ? hit.dataset.id : NaN);
  return Number.isInteger(id) ? id : null;
}

function rememberCatalog(catalog: ItemCatalog): void {
  itemCatalog = catalog;
  if (catalog.names.size) hydrateDetail();
}

function bindBrandMotion(): void {
  const brand = document.querySelector(".brand");
  const live = document.querySelector(".brand-live");
  if (!(brand instanceof HTMLElement) || !(live instanceof HTMLImageElement)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const src = live.dataset.src;
  if (!src) return;
  const play = () => {
    live.src = src;
  };
  const stop = () => {
    live.removeAttribute("src");
  };
  brand.addEventListener("mouseenter", play);
  brand.addEventListener("focusin", play);
  brand.addEventListener("mouseleave", stop);
  brand.addEventListener("focusout", (event) => {
    if (!brand.contains(event.relatedTarget as Node | null)) stop();
  });
}

async function start(): Promise<void> {
  bindTheme();
  bindHoverTips();
  bindBrandMotion();
  bindOverlayDemo();
  bindDownloads(DOWNLOADS);
  void detailsMap();
  try {
    snapshot = await loadStats();
    champions = sortChampions(snapshot.champions);
    void loadItemCatalog(snapshot.patch).then(rememberCatalog);
    void loadAugmentTexts().then((texts) => {
      augmentTexts = texts;
      paint();
      hydrateDetail();
    });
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
    bounceChamp(event.target);
    history.replaceState(null, "", `#c-${id}`);
    void openChampion(id);
  }
});
window.addEventListener("hashchange", applyHash);
void start();
