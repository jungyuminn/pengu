export function formatCount(current: number): string {
  return Math.round(Math.max(0, current)).toLocaleString("ko-KR");
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function countUp(el: HTMLElement, formatted: string): void {
  const raw = Number(formatted.replaceAll(",", ""));
  if (!Number.isFinite(raw) || prefersReducedMotion()) {
    el.textContent = formatted;
    return;
  }
  el.dataset.counting = "1";
  el.classList.add("is-run");
  const inner = document.createElement("span");
  inner.className = "count-val";
  inner.textContent = "0";
  el.replaceChildren(inner);
  el.style.width = `${inner.getBoundingClientRect().width}px`;
  const start = performance.now();
  const duration = 2400;
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / duration);
    writeCount(el, inner, formatCount(raw * easeInOutCubic(t)));
    if (t < 1) {
      requestAnimationFrame(tick);
      return;
    }
    el.classList.remove("is-run");
    el.style.width = "";
    el.textContent = formatted;
    delete el.dataset.counting;
  };
  requestAnimationFrame(tick);
}

function writeCount(el: HTMLElement, inner: HTMLElement, text: string): void {
  const prev = inner.textContent ?? "";
  if (prev === text) return;
  const grew = text.length > prev.length;
  const from = el.getBoundingClientRect().width;
  inner.textContent = text;
  if (!grew) return;
  const to = inner.getBoundingClientRect().width;
  el.style.transition = "none";
  el.style.width = `${from}px`;
  void el.offsetWidth;
  el.style.transition = "";
  el.style.width = `${to}px`;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
