import { upcomingNotice, showSoon } from "./soon.js";

export const MODE_LABELS = {
  mayhem: "무작위 총력전: 아수라장",
  arena: "아레나",
} as const;

export function bindModes(): void {
  const wrap = document.querySelector("#modeMenu");
  const toggle = document.querySelector("#modeToggle");
  const pop = document.querySelector("#modeOptions");
  if (!(wrap instanceof HTMLElement) || !(toggle instanceof HTMLElement) || !(pop instanceof HTMLElement)) return;

  toggle.addEventListener("click", (event) => {
    if (window.matchMedia("(hover: hover)").matches) return;
    event.preventDefault();
    setOpen(!isOpen());
  });
  pop.querySelectorAll("[data-page]").forEach((item) => {
    item.addEventListener("click", () => setOpen(false));
  });
  document.querySelectorAll("[data-mode]").forEach((item) => {
    item.addEventListener("click", (event) => {
      if (!(item instanceof HTMLElement)) return;
      const notice = upcomingNotice(item.dataset.mode);
      setOpen(false);
      if (!notice) return;
      event.preventDefault();
      showSoon(notice);
    });
  });
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Node) || wrap.contains(event.target)) return;
    setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
}

function isOpen(): boolean {
  return document.querySelector("#modeToggle")?.getAttribute("aria-expanded") === "true";
}

function setOpen(open: boolean): void {
  const toggle = document.querySelector("#modeToggle");
  const pop = document.querySelector("#modeOptions");
  if (!(toggle instanceof HTMLElement) || !(pop instanceof HTMLElement)) return;
  toggle.setAttribute("aria-expanded", String(open));
  pop.classList.toggle("is-open", open);
}
