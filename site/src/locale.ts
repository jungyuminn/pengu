export type Locale = "ko" | "en";

const KEY = "pengu-locale";
const listeners = new Set<() => void>();

export function asLocale(value: unknown): Locale {
  return value === "en" ? "en" : "ko";
}

function readStored(): Locale {
  if (typeof document !== "undefined" && document.documentElement.dataset.locale) {
    return asLocale(document.documentElement.dataset.locale);
  }
  try {
    return asLocale(localStorage.getItem(KEY));
  } catch {
    return "ko";
  }
}

let locale: Locale = readStored();

export function currentLocale(): Locale {
  return locale;
}

export function localeTag(): string {
  return currentLocale() === "en" ? "en-US" : "ko-KR";
}

export function applyLocale(next: Locale): void {
  locale = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* ignore quota / private mode */
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
    document.documentElement.dataset.locale = next;
  }
  for (const listener of listeners) listener();
}

export function onLocaleChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function localizedName(names: { ko?: string; en?: string }): string {
  const ko = names.ko?.trim() ?? "";
  const en = names.en?.trim() ?? "";
  return currentLocale() === "en" ? en || ko : ko || en;
}
