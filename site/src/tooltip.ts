import { t } from "./copy.js";
import { splitItemTipBody } from "./item-text.js";

const tip = document.createElement("div");
tip.className = "aug-tip";
document.body.append(tip);

let hideTimer = 0;
let activeHost: Element | null = null;
let bound = false;

export function bindHoverTips(): void {
  if (bound) return;
  bound = true;
  document.addEventListener("pointerover", onOver);
  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerout", onOut);
}

function hostOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest("[data-tip], [data-tip-title]") : null;
}

function onOver(event: PointerEvent): void {
  const host = hostOf(event.target);
  if (!host) return;
  const title = host.getAttribute("data-tip-title");
  const text = host.getAttribute("data-tip");
  if (!title && !text) return;
  window.clearTimeout(hideTimer);
  activeHost = host;
  fillTip(host, title, text, host.getAttribute("data-tip-kind"));
  placeTip(event);
  if (tip.classList.contains("open")) return;
  if (prefersReducedMotion()) {
    tip.classList.add("open");
    return;
  }
  void tip.offsetWidth;
  tip.classList.add("open");
}

function onMove(event: PointerEvent): void {
  if (!tip.classList.contains("open") && !activeHost) return;
  if (!hostOf(event.target)) return;
  placeTip(event);
}

function onOut(event: PointerEvent): void {
  const host = hostOf(event.target);
  if (!host || host.contains(event.relatedTarget as Node | null)) return;
  hideTip();
}

function fillTip(host: HTMLElement, title: string | null, text: string | null, kind: string | null): void {
  tip.replaceChildren();
  if (kind) tip.dataset.kind = kind;
  else delete tip.dataset.kind;
  if (kind === "item") {
    fillItemTip(host, title, text);
    return;
  }
  if (kind === "augment") {
    fillAugmentTip(host, title, text);
    return;
  }
  if (title) {
    const name = document.createElement("strong");
    name.textContent = title;
    tip.append(name);
  }
  if (text && text !== title) {
    const body = document.createElement("span");
    body.textContent = text;
    tip.append(body);
  }
}

function fillAugmentTip(host: HTMLElement, title: string | null, text: string | null): void {
  appendTipHead(host, title);
  if (text && text !== title) {
    const body = document.createElement("span");
    body.textContent = text;
    tip.append(body);
  }
}

function fillItemTip(host: HTMLElement, title: string | null, text: string | null): void {
  const gold = Number(host.getAttribute("data-tip-gold"));
  const goldText =
    Number.isFinite(gold) && gold > 0 ? t("item.gold", { n: Math.round(gold).toLocaleString("en-US") }) : "";
  appendTipHead(host, title, goldText);

  const parsed = splitItemTipBody(text && text !== title ? text : "");
  if (parsed.stats.length) {
    const list = document.createElement("ul");
    list.className = "item-tip-stats";
    for (const line of parsed.stats) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    tip.append(list);
  }
  for (const section of parsed.sections) {
    const wrap = document.createElement("div");
    wrap.className = "item-tip-passive";
    if (section.heading) {
      const heading = document.createElement("b");
      heading.textContent = section.heading;
      wrap.append(heading);
    }
    if (section.body) {
      const body = document.createElement("span");
      body.textContent = section.body;
      wrap.append(body);
    }
    tip.append(wrap);
  }
}

function appendTipHead(host: HTMLElement, title: string | null, goldText = ""): void {
  const head = document.createElement("div");
  head.className = "item-tip-head";
  const src = host.getAttribute("data-tip-icon") || host.querySelector("img")?.getAttribute("src");
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    head.append(img);
  }
  const meta = document.createElement("div");
  meta.className = "item-tip-meta";
  if (title) {
    const name = document.createElement("strong");
    name.textContent = title;
    meta.append(name);
  }
  if (goldText) {
    const cost = document.createElement("em");
    cost.className = "item-tip-gold";
    cost.textContent = goldText;
    meta.append(cost);
  }
  if (meta.childNodes.length) head.append(meta);
  if (head.childNodes.length) tip.append(head);
}

function hideTip(): void {
  activeHost = null;
  tip.classList.remove("open");
  if (prefersReducedMotion()) return;
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    if (!activeHost) tip.style.left = "";
  }, 180);
}

function placeTip(event: PointerEvent): void {
  const pad = 12;
  const x = event.clientX + 14;
  const y = event.clientY + 18;
  const width = tip.offsetWidth;
  const height = tip.offsetHeight;
  tip.style.left = `${Math.min(x, window.innerWidth - width - pad)}px`;
  tip.style.top = `${Math.min(y, window.innerHeight - height - pad)}px`;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
