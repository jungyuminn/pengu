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
  unpinCdragonUrl,
  type SiteChampion,
  type SiteDetail,
  type SiteStats,
} from "./stats.js";
import { t } from "./copy.js";
import { syncedLabel } from "./format.js";
import { bindLocale } from "./locale-ui.js";
import { localizedName, onLocaleChange } from "./locale.js";
import { bindMmrPage } from "./mmr-page.js";
import { bindModes } from "./modes.js";
import { championIdFromHash, markNav, pageFromHash, patchFromSearch, type SitePage } from "./pages.js";
import { indexFromPatch, loadPatchIndex, patchDetailsUrl, patchStatsUrl, type SitePatchIndex } from "./patch-index.js";
import { bindPatchPick } from "./patch-pick.js";
import { bindSoonDialog } from "./soon.js";
import { bindTheme } from "./theme.js";
import { bindHoverTips } from "./tooltip.js";
import { championGradeBoard, renderStats } from "./view.js";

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
let champBoardPainted = false;
let mmrPage: ReturnType<typeof bindMmrPage> | undefined;
let patchIndex: SitePatchIndex | null = null;
let currentPatch = "";
let selectedPatch = "";
const patchPick = bindPatchPick((patch) => { void selectPatch(patch); });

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
  paintChampBoard();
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

function paintChampBoard(): void {
  const board = document.querySelector("#champBoard");
  if (!(board instanceof HTMLElement) || !snapshot) return;
  if (document.querySelector("#champView")?.hasAttribute("hidden")) return;
  if (champBoardPainted && board.querySelector(".grade-chip")) {
    board.querySelectorAll(".grade-chip").forEach((chip) => {
      if (!(chip instanceof HTMLElement)) return;
      chip.classList.toggle("active", Number(chip.dataset.id) === selected);
    });
    return;
  }
  champBoardPainted = true;
  board.innerHTML = championGradeBoard(champions, selected, snapshot.patch, snapshot.games);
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

function showPage(page: SitePage): void {
  document.body.dataset.page = page;
  document.querySelector(".stage")?.removeAttribute("hidden");
  document.querySelector("#tiers")?.toggleAttribute("hidden", page === "augments" || page === "mmr");
  document.querySelector("#augments")?.toggleAttribute("hidden", page !== "augments");
  document.querySelector("#mmr")?.toggleAttribute("hidden", page !== "mmr");
  document.querySelector("#champView")?.toggleAttribute("hidden", page !== "champions");
  document.querySelector(".live-board")?.toggleAttribute("hidden", page !== "stats");
  if (page === "stats") showIdleDetail();
  if (page === "champions") paintChampBoard();
  if (page === "augments") paintAugments();
  if (page === "mmr") {
    mmrPage ??= bindMmrPage();
    void mmrPage.open();
  } else mmrPage?.close();
  paintBoardTitle(page);
  markNav(page);
}

function paintBoardTitle(page: SitePage): void {
  const title = document.querySelector("#statsTitle");
  if (title instanceof HTMLElement) {
    title.textContent = page === "champions" ? t("head.championTier") : t("nav.stats");
  }
}

function askedPatch(): string | null {
  const asked = patchFromSearch(location.search);
  return asked && patchIndex?.patches.some((row) => row.patch === asked) ? asked : null;
}

function rememberPatch(hash = location.hash): void {
  const url = new URL(location.href);
  url.hash = hash.startsWith("#") ? hash : `#${hash}`;
  if (!currentPatch || selectedPatch === currentPatch) url.searchParams.delete("p");
  else url.searchParams.set("p", selectedPatch);
  history.replaceState(null, "", url);
}

async function selectPatch(patch: string): Promise<void> {
  if (patch === selectedPatch) return;
  if (patchIndex && !patchIndex.patches.some((row) => row.patch === patch)) return;
  selectedPatch = patch;
  rememberPatch();
  details = null;
  detailsLoading = null;
  listQuery = null;
  champBoardPainted = false;
  bannerReady = false;
  itemCatalog = emptyItemCatalog();
  patchPick.paint(patchIndex, selectedPatch);
  try {
    snapshot = await loadStats(patchStatsUrl(selectedPatch, currentPatch));
    champions = sortChampions(snapshot.champions);
    if (selected != null && !champions.some((row) => row.id === selected)) selected = null;
    void loadItemCatalog(snapshot.patch).then(rememberCatalog);
    void detailsMap().catch(() => { detailsLoading = null; });
    if (status) status.textContent = "";
    paint();
    if (selected != null) void openChampion(selected);
    else hydrateDetail();
  } catch {
    if (status) status.textContent = t("status.failStats");
  }
}

function applyHash(): void {
  const hash = location.hash.replace(/^#/, "");
  const champ = championIdFromHash(hash);
  if (champ != null) {
    void openChampion(champ);
    return;
  }
  selected = null;
  showPage(pageFromHash(hash));
}

async function detailsMap(): Promise<Map<number, SiteDetail>> {
  if (details) return details;
  const url = patchDetailsUrl(selectedPatch || currentPatch, currentPatch);
  detailsLoading ??= loadDetails(url).then((map) => {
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
          augmentNames: new Map(
            snapshot.augments.flatMap((row) => {
              const id = row.numericId;
              return id != null ? [[id, localizedName(row.names)] as const] : [];
            }),
          ),
          name: champ ? localizedName(champ.names) : detail.name,
          sample: detail.sample ?? champ?.sample,
          games: snapshot.games,
          currentPatch,
        },
        enter,
      )
    : `<p class="empty">${t("detail.missing")}</p>`;
}

function hydrateDetail(): void {
  if (selected == null || !details) return;
  paintChampion(selected, details, false);
}

async function openChampion(id: number): Promise<void> {
  selected = id;
  showPage("stats");
  paint();
  if (!(detailPane instanceof HTMLElement)) return;
  detailPane.hidden = false;
  if (details) {
    paintChampion(id, details);
    return;
  }
  detailPane.innerHTML = `<p class="empty">${t("detail.loading")}</p>`;
  try {
    const map = await detailsMap();
    if (selected !== id) return;
    paintChampion(id, map);
  } catch {
    if (selected === id) detailPane.innerHTML = `<p class="empty">${t("detail.fail")}</p>`;
  }
}

function bounceChamp(target: EventTarget | null): void {
  if (!(target instanceof Element)) return;
  const row = target.closest(".champ-row, .grade-chip[data-id]");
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

function relocalize(): void {
  listQuery = null;
  champBoardPainted = false;
  bannerReady = false;
  paintBoardTitle(pageFromHash(location.hash));
  patchPick.paint(patchIndex, selectedPatch);
  if (snapshot) void loadItemCatalog(snapshot.patch).then(rememberCatalog);
  paint();
  hydrateDetail();
}

async function start(): Promise<void> {
  bindTheme();
  bindLocale();
  onLocaleChange(relocalize);
  bindSoonDialog();
  bindModes();
  bindHoverTips();
  bindBrandMotion();
  bindOverlayDemo();
  bindDownloads(DOWNLOADS);
  if (pageFromHash(location.hash) === "mmr") showPage("mmr");
  try {
    const [stats, index] = await Promise.all([loadStats(), loadPatchIndex()]);
    snapshot = stats;
    champions = sortChampions(snapshot.champions);
    patchIndex = index ?? indexFromPatch(snapshot.patch, snapshot.games);
    currentPatch = patchIndex?.current ?? snapshot.patch;
    selectedPatch = askedPatch() ?? currentPatch;
    patchPick.paint(patchIndex, selectedPatch);
    if (selectedPatch !== currentPatch) {
      snapshot = await loadStats(patchStatsUrl(selectedPatch, currentPatch));
      champions = sortChampions(snapshot.champions);
    }
    void detailsMap().catch(() => { detailsLoading = null; });
    void loadItemCatalog(snapshot.patch).then(rememberCatalog);
    void loadAugmentTexts().then((texts) => {
      augmentTexts = texts;
      paint();
      hydrateDetail();
    });
    if (status) status.textContent = "";
    applyHash();
    paint();
  } catch {
    if (count) count.textContent = t("status.failCount");
    if (status) status.textContent = t("status.failStats");
  }
}

search?.addEventListener("input", paint);
augSearch?.addEventListener("input", paint);
document.addEventListener("click", (event) => {
  const id = idFrom(event.target);
  if (id != null) {
    bounceChamp(event.target);
    rememberPatch(`#c-${id}`);
    void openChampion(id);
  }
});
document.addEventListener("error", (event) => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || image.dataset.cdragonTried) return;
  const next = unpinCdragonUrl(image.src);
  if (next === image.src) return;
  image.dataset.cdragonTried = "1";
  image.src = next;
}, true);
window.addEventListener("hashchange", applyHash);
window.addEventListener("popstate", () => {
  const next = askedPatch() ?? currentPatch;
  if (next && next !== selectedPatch) void selectPatch(next);
});
void start();
