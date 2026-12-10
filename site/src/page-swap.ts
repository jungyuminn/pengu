import type { SitePage } from "./pages.js";

export const PAGE_PANEL: Record<SitePage, string> = {
  stats: "#tiers",
  champions: "#tiers",
  augments: "#augments",
  mmr: "#mmr",
};

export const PAGE_VIEW: Record<SitePage, string | null> = {
  stats: ".live-board",
  champions: "#champView",
  augments: null,
  mmr: null,
};

const PANELS = ["#tiers", "#augments", "#mmr"] as const;
const VIEWS = [".live-board", "#champView"] as const;
const SWAP_MS = 360;

let shown: SitePage | null = null;
let token = 0;

export function swapToPage(page: SitePage, onShown: () => void): void {
  const prev = shown;
  shown = page;
  const mine = ++token;
  if (prev == null || prev === page || reduceMotion()) {
    settle(page);
    onShown();
    return;
  }
  const kind = PAGE_PANEL[prev] === PAGE_PANEL[page] ? "view" : "panel";
  const outgoing = surface(prev, kind);
  const incoming = revealIncoming(page, kind);
  if (!outgoing || !incoming) {
    settle(page);
    onShown();
    return;
  }
  onShown();
  outgoing.classList.add("is-page-swap");
  void incoming.offsetWidth;
  outgoing.classList.add("is-page-leave");
  incoming.classList.remove("is-page-enter");
  window.setTimeout(() => {
    if (mine !== token) return;
    hideOutgoing(prev, kind);
    clearSwap(outgoing);
    clearSwap(incoming);
  }, SWAP_MS);
}

function settle(page: SitePage): void {
  document.querySelectorAll(".is-page-swap, .is-page-leave, .is-page-enter").forEach((el) => {
    el.classList.remove("is-page-swap", "is-page-leave", "is-page-enter");
  });
  for (const sel of PANELS) {
    const el = query(sel);
    if (el) el.hidden = sel !== PAGE_PANEL[page];
  }
  syncViews(page);
}

function revealIncoming(page: SitePage, kind: "view" | "panel"): HTMLElement | null {
  const incoming = surface(page, kind);
  if (!incoming) return null;
  incoming.classList.add("is-page-swap", "is-page-enter");
  incoming.hidden = false;
  if (kind === "panel") syncViews(page);
  return incoming;
}

function hideOutgoing(prev: SitePage, kind: "view" | "panel"): void {
  if (kind === "panel") {
    const panel = query(PAGE_PANEL[prev]);
    if (panel) panel.hidden = true;
    return;
  }
  const view = PAGE_VIEW[prev];
  const el = view ? query(view) : null;
  if (el) el.hidden = true;
}

function syncViews(page: SitePage): void {
  const view = PAGE_VIEW[page];
  if (view == null) return;
  for (const sel of VIEWS) {
    const el = query(sel);
    if (el) el.hidden = sel !== view;
  }
}

function surface(page: SitePage, kind: "view" | "panel"): HTMLElement | null {
  if (kind === "view") {
    const view = PAGE_VIEW[page];
    return view ? query(view) : null;
  }
  return query(PAGE_PANEL[page]);
}

function clearSwap(el: HTMLElement): void {
  el.classList.remove("is-page-swap", "is-page-leave", "is-page-enter");
}

function query(sel: string): HTMLElement | null {
  const el = document.querySelector(sel);
  return el instanceof HTMLElement ? el : null;
}

function reduceMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
