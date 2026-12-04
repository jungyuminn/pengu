const KEY = "pengu-theme";

export type Theme = "dark" | "light";
export type ThemePreference = Theme | "system";

const LABELS: Record<ThemePreference, string> = {
  light: "라이트 모드",
  dark: "다크 모드",
  system: "시스템 설정",
};

export function asThemePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" || value === "system" ? value : "dark";
}

export function resolvedTheme(preference: ThemePreference, systemLight: boolean): Theme {
  if (preference === "light" || preference === "dark") return preference;
  return systemLight ? "light" : "dark";
}

export function currentPreference(): ThemePreference {
  try {
    return asThemePreference(localStorage.getItem(KEY));
  } catch {
    return "dark";
  }
}

export function systemPrefersLight(): boolean {
  return window.matchMedia("(prefers-color-scheme: light)").matches;
}

export function setPreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(KEY, preference);
  } catch {
    /* ignore quota / private mode */
  }
  applyTheme(preference);
  syncMenu(preference);
}

export function bindTheme(): void {
  const toggle = document.querySelector("#themeToggle");
  const menu = document.querySelector("#themeMenu");
  if (!(toggle instanceof HTMLButtonElement) || !(menu instanceof HTMLElement)) return;

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (window.matchMedia("(hover: hover)").matches) return;
    setOpen(!isOpen());
  });
  menu.querySelectorAll("[data-theme-pref]").forEach((item) => {
    item.addEventListener("click", (event) => {
      event.stopPropagation();
      const pref = asThemePreference((item as HTMLElement).dataset.themePref);
      setPreference(pref);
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
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (currentPreference() === "system") applyTheme("system");
  });
  applyTheme(currentPreference());
  syncMenu(currentPreference());
}

function applyTheme(preference: ThemePreference): void {
  document.documentElement.dataset.theme = resolvedTheme(preference, systemPrefersLight());
}

function isOpen(): boolean {
  return document.querySelector("#themeToggle")?.getAttribute("aria-expanded") === "true";
}

function setOpen(open: boolean): void {
  const toggle = document.querySelector("#themeToggle");
  const pop = document.querySelector("#themeOptions");
  if (!(toggle instanceof HTMLButtonElement) || !(pop instanceof HTMLElement)) return;
  toggle.setAttribute("aria-expanded", String(open));
  pop.setAttribute("aria-hidden", String(!open));
  pop.classList.toggle("is-open", open);
}

function syncMenu(preference: ThemePreference): void {
  const toggle = document.querySelector("#themeToggle");
  if (toggle instanceof HTMLButtonElement) {
    toggle.setAttribute("aria-label", LABELS[preference]);
  }
  document.querySelectorAll("[data-theme-pref]").forEach((item) => {
    if (!(item instanceof HTMLElement)) return;
    const selected = asThemePreference(item.dataset.themePref) === preference;
    item.setAttribute("aria-checked", String(selected));
  });
}
