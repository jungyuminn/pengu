export function formatCount(current: number): string {
  return Math.round(Math.max(0, current)).toLocaleString("ko-KR");
}

export function countStart(raw: number): number {
  const n = Math.round(Math.max(0, raw));
  if (n < 10) return 0;
  return 10 ** (String(n).length - 1);
}

export function easeOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 1.25;
}

export function countUp(el: HTMLElement, formatted: string): void {
  const raw = Number(formatted.replaceAll(",", ""));
  if (!Number.isFinite(raw) || prefersReducedMotion()) {
    el.textContent = formatted;
    return;
  }
  const from = countStart(raw);
  el.dataset.counting = "1";
  el.setAttribute("aria-label", formatted);
  el.classList.add("is-run");
  const ghost = document.createElement("span");
  ghost.className = "count-ghost";
  ghost.setAttribute("aria-hidden", "true");
  ghost.textContent = formatted;
  const live = document.createElement("span");
  live.className = "count-live";
  live.textContent = formatCount(from);
  el.replaceChildren(ghost, live);
  const start = performance.now();
  const duration = 2600;
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / duration);
    live.textContent = formatCount(from + (raw - from) * easeOut(t));
    if (t < 1) {
      requestAnimationFrame(tick);
      return;
    }
    delete el.dataset.counting;
  };
  requestAnimationFrame(tick);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
