export type SitePage = "stats" | "champions" | "augments" | "mmr";

export function pageFromHash(raw: string): SitePage {
  const hash = raw.replace(/^#/, "");
  if (hash === "mmr") return "mmr";
  if (hash === "augments") return "augments";
  if (hash === "champions") return "champions";
  return "stats";
}

export function championIdFromHash(raw: string): number | null {
  const champ = /^c-(\d+)$/.exec(raw.replace(/^#/, ""));
  if (!champ) return null;
  const id = Number(champ[1]);
  return Number.isInteger(id) ? id : null;
}

export function patchFromSearch(search: string): string | null {
  const value = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("p");
  return value && /^\d+\.\d+$/.test(value) ? value : null;
}

export function markNav(page: SitePage): void {
  document.querySelectorAll(".mode-item[data-page]").forEach((item) => {
    if (!(item instanceof HTMLElement)) return;
    const on = item.dataset.page === page;
    item.classList.toggle("is-on", on);
    item.setAttribute("aria-checked", String(on));
    if (on) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
}
