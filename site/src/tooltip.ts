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
  fillTip(title, text, host.getAttribute("data-tip-kind"));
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

function fillTip(title: string | null, text: string | null, kind: string | null): void {
  tip.replaceChildren();
  if (kind) tip.dataset.kind = kind;
  else delete tip.dataset.kind;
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
