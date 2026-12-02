import { championIconUrl, type SiteChampion } from "./stats.js";

export function mountTape(root: HTMLElement, champions: SiteChampion[]): void {
  const s = champions.filter((row) => row.grade === "S");
  const extra = champions.filter((row) => row.grade === "A").slice(0, 5);
  const rows = [...s, ...extra];
  const wrap = document.createElement("div");
  wrap.className = "friends-row";
  for (const [index, row] of rows.entries()) {
    const el = face(row);
    el.style.setProperty("--i", String(index));
    wrap.append(el);
  }
  root.replaceChildren(wrap);
}

function face(row: SiteChampion): HTMLSpanElement {
  const el = document.createElement("span");
  el.className = "face";
  const img = document.createElement("img");
  img.src = championIconUrl(row);
  img.alt = "";
  el.append(img);
  return el;
}
