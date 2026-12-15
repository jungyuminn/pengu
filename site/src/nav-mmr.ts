import { currentLocale, onLocaleChange } from "./locale.js";

function paintNavMmr(): void {
  const label = currentLocale() === "en" ? "Mayhem match search" : "아수라장 전적 검색";
  document.querySelectorAll('[data-i18n="nav.mmr"]').forEach((node) => {
    node.textContent = label;
  });
}

export function bindNavMmr(): void {
  onLocaleChange(paintNavMmr);
  paintNavMmr();
}
