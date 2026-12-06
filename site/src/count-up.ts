export function formatCount(current: number): string {
  return Math.round(Math.max(0, current)).toLocaleString("ko-KR");
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function countPrepend(from: string, to: string): string {
  const extra = [...to].length - [...from].length;
  return extra > 0 ? [...to].slice(0, extra).join("") : "";
}

export function countUp(el: HTMLElement, formatted: string): void {
  const raw = Number(formatted.replaceAll(",", ""));
  if (!Number.isFinite(raw) || prefersReducedMotion()) {
    el.textContent = formatted;
    return;
  }
  el.dataset.counting = "1";
  el.classList.add("is-run");
  el.replaceChildren();
  let shown = "";
  const start = performance.now();
  const duration = 2400;
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / duration);
    const text = t < 1 ? formatCount(raw * easeInOutCubic(t)) : formatted;
    if (text !== shown) {
      paintCount(el, shown, text);
      shown = text;
    }
    if (t < 1) {
      requestAnimationFrame(tick);
      return;
    }
    el.classList.remove("is-run");
    el.textContent = formatted;
    delete el.dataset.counting;
  };
  requestAnimationFrame(tick);
}

function paintCount(el: HTMLElement, from: string, to: string): void {
  const next = [...to];
  const extra = next.length - [...from].length;
  if (extra > 0) {
    const head = document.createDocumentFragment();
    for (let i = 0; i < extra; i++) head.append(growGlyph(next[i]));
    el.prepend(head);
  } else if (extra < 0) {
    const prev = glyphs(el);
    for (let i = 0; i < -extra; i++) prev[i]?.remove();
  }
  glyphs(el).forEach((node, i) => {
    const ch = next[i];
    if (ch == null) return;
    if (node.textContent !== ch) node.textContent = ch;
    node.className = ch === "," ? "count-sep" : "count-ch";
  });
}

function glyphs(el: HTMLElement): HTMLElement[] {
  return Array.from(el.querySelectorAll<HTMLElement>(".count-ch, .count-sep"));
}

function growGlyph(ch: string): HTMLSpanElement {
  const wrap = document.createElement("span");
  wrap.className = "count-grow";
  const glyph = document.createElement("span");
  glyph.className = ch === "," ? "count-sep" : "count-ch";
  glyph.textContent = ch;
  wrap.append(glyph);
  return wrap;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
