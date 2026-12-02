const KEY = "pengu-theme";

export type Theme = "dark" | "light";

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(KEY, theme);
  syncToggle();
}

export function bindTheme(): void {
  document.querySelector("#themeToggle")?.addEventListener("click", () => {
    setTheme(currentTheme() === "dark" ? "light" : "dark");
  });
  syncToggle();
}

function syncToggle(): void {
  const button = document.querySelector("#themeToggle");
  if (!(button instanceof HTMLButtonElement)) return;
  const light = currentTheme() === "light";
  button.setAttribute("aria-pressed", String(light));
  button.setAttribute("aria-label", light ? "다크 모드" : "라이트 모드");
}
