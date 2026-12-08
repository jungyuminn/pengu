export function formatCount(current: number): string {
  return Math.round(Math.max(0, current)).toLocaleString("ko-KR");
}

export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function countUp(el: HTMLElement, formatted: string): void {
  const raw = Number(formatted.replaceAll(",", ""));
  if (!Number.isFinite(raw) || prefersReducedMotion()) {
    el.textContent = formatted;
    return;
  }
  el.dataset.counting = "1";
  el.setAttribute("aria-label", formatted);
  el.classList.add("is-run");
  const ghost = document.createElement("span");
  ghost.className = "count-ghost";
  ghost.setAttribute("aria-hidden", "true");
  ghost.textContent = formatted;
  const live = document.createElement("span");
  live.className = "count-live";
  live.textContent = formatCount(0);
  el.replaceChildren(ghost, live);
  const start = performance.now();
  const duration = 1800;
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / duration);
    if (t < 1) {
      live.textContent = formatCount(raw * easeOutCubic(t));
      requestAnimationFrame(tick);
      return;
    }
    el.classList.remove("is-run");
    el.textContent = formatted;
    delete el.dataset.counting;
  };
  requestAnimationFrame(tick);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
