import {
  groupPatchesBySeason,
  seasonLabel,
  type SitePatchIndex,
  type SitePatchSeason,
} from "./patch-index.js";
import { patchLabel } from "./format.js";
import { t } from "./copy.js";

const CHECK = `<svg class="theme-check" viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
  <path d="M5.5 13.2L10.8 18.8 20.2 4.8" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export function bindPatchPick(onSelect: (patch: string) => void): {
  paint(index: SitePatchIndex | null, selected: string): void;
} {
  const roots = Array.from(document.querySelectorAll("[data-patch-pick]")).filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  );
  for (const root of roots) {
    if (root.dataset.bound === "1") continue;
    root.dataset.bound = "1";
    root.addEventListener("click", (event) => {
      const toggle = event.currentTarget instanceof HTMLElement
        ? event.currentTarget.querySelector(".patch-toggle")
        : null;
      const item = event.target instanceof Element ? event.target.closest("[data-patch]") : null;
      if (item instanceof HTMLElement && item.dataset.patch) {
        event.stopPropagation();
        setOpen(root, false);
        onSelect(item.dataset.patch);
        return;
      }
      if (toggle instanceof HTMLElement && (event.target === toggle || toggle.contains(event.target as Node))) {
        event.stopPropagation();
        if (window.matchMedia("(hover: hover)").matches) return;
        setOpen(root, !isOpen(root));
      }
    });
  }
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Node)) return;
    for (const root of roots) {
      if (!root.contains(event.target)) setOpen(root, false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") roots.forEach((root) => setOpen(root, false));
  });

  return {
    paint(index, selected) {
      for (const root of roots) paintRoot(root, index, selected);
    },
  };
}

function paintRoot(root: HTMLElement, index: SitePatchIndex | null, selected: string): void {
  if (!index || index.patches.length === 0) {
    root.hidden = true;
    root.replaceChildren();
    delete root.dataset.patchList;
    return;
  }
  const chosen = index.patches.find((row) => row.patch === selected) ?? index.patches[0]!;
  const signature = index.patches.map((row) => row.patch).join(",");
  root.hidden = false;
  if (!root.querySelector(".patch-toggle")) {
    root.innerHTML = `<button type="button" class="patch-toggle" aria-haspopup="menu" aria-expanded="false">
      <span class="patch-value"></span>
    </button>
    <div class="patch-pop">
      <div class="patch-pop-scroll" role="menu"></div>
    </div>`;
  }
  const toggle = root.querySelector(".patch-toggle");
  const value = root.querySelector(".patch-value");
  const menu = root.querySelector(".patch-pop-scroll");
  if (toggle instanceof HTMLElement) toggle.setAttribute("aria-label", t("patch.pick"));
  if (value) value.textContent = patchLabel(chosen.patch);
  if (menu && root.dataset.patchList !== signature) {
    root.dataset.patchList = signature;
    menu.innerHTML = groupPatchesBySeason(index.patches).map(groupHtml).join("");
  }
  root.querySelectorAll("[data-patch]").forEach((item) => {
    if (!(item instanceof HTMLElement)) return;
    item.setAttribute("aria-checked", String(item.dataset.patch === chosen.patch));
  });
}

function groupHtml(group: { season: SitePatchSeason; patches: { patch: string }[] }): string {
  const items = group.patches.map((row) => (
    `<button type="button" role="menuitemradio" data-patch="${row.patch}">
      <span>${patchLabel(row.patch)}</span>${CHECK}
    </button>`
  )).join("");
  return `<p class="patch-season">${seasonLabel(group.season)}</p>${items}`;
}

function isOpen(root: HTMLElement): boolean {
  return root.querySelector(".patch-toggle")?.getAttribute("aria-expanded") === "true";
}

function setOpen(root: HTMLElement, open: boolean): void {
  const toggle = root.querySelector(".patch-toggle");
  const pop = root.querySelector(".patch-pop");
  if (!(toggle instanceof HTMLElement) || !(pop instanceof HTMLElement)) return;
  toggle.setAttribute("aria-expanded", String(open));
  pop.classList.toggle("is-open", open);
  if (open) {
    root.querySelector("[data-patch][aria-checked='true']")?.scrollIntoView({ block: "nearest" });
  }
}
