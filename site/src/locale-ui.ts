import { t, type CopyKey } from "./copy.js";
import { applyLocale, asLocale, currentLocale, onLocaleChange } from "./locale.js";

export function applyStaticCopy(): void {
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    const key = node.dataset.i18n as CopyKey | undefined;
    if (key) node.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    if (!(node instanceof HTMLInputElement)) return;
    const key = node.dataset.i18nPlaceholder as CopyKey | undefined;
    if (key) node.placeholder = t(key);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    const key = node.dataset.i18nAria as CopyKey | undefined;
    if (key) node.setAttribute("aria-label", t(key));
  });
  syncLangMenu();
}

export function bindLocale(): void {
  const toggle = document.querySelector("#langToggle");
  const menu = document.querySelector("#langMenu");
  if (!(toggle instanceof HTMLButtonElement) || !(menu instanceof HTMLElement)) {
    applyStaticCopy();
    return;
  }
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (window.matchMedia("(hover: hover)").matches) return;
    setOpen(!isOpen());
  });
  menu.querySelectorAll("[data-locale]").forEach((item) => {
    item.addEventListener("click", (event) => {
      event.stopPropagation();
      applyLocale(asLocale((item as HTMLElement).dataset.locale));
      setOpen(false);
      toggle.blur();
    });
  });
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Node) || menu.contains(event.target)) return;
    setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  onLocaleChange(applyStaticCopy);
  applyStaticCopy();
}

function isOpen(): boolean {
  return document.querySelector("#langToggle")?.getAttribute("aria-expanded") === "true";
}

function setOpen(open: boolean): void {
  const toggle = document.querySelector("#langToggle");
  const pop = document.querySelector("#langOptions");
  if (!(toggle instanceof HTMLButtonElement) || !(pop instanceof HTMLElement)) return;
  toggle.setAttribute("aria-expanded", String(open));
  pop.setAttribute("aria-hidden", String(!open));
  pop.classList.toggle("is-open", open);
}

function syncLangMenu(): void {
  const locale = currentLocale();
  const toggle = document.querySelector("#langToggle");
  if (toggle instanceof HTMLButtonElement) toggle.setAttribute("aria-label", t("lang.label"));
  document.querySelectorAll("[data-locale]").forEach((item) => {
    if (!(item instanceof HTMLElement)) return;
    item.setAttribute("aria-checked", String(asLocale(item.dataset.locale) === locale));
  });
}
