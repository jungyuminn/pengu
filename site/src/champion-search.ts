import { CHAMPION_NICKNAMES } from "./champion-nicknames.js";
import { choseong, normalizeSearch } from "./format.js";
import { qwertyChoseong, qwertyToHangul } from "./qwerty-hangul.js";

export function championSearchText(champion: {
  id: number;
  key: string;
  names: { ko: string; en: string };
}): string {
  const nicknames = CHAMPION_NICKNAMES[champion.id] ?? [];
  const parts = [
    champion.names.ko,
    champion.names.en,
    champion.key,
    ...derivedKeys(champion.names.ko),
    ...derivedKeys(champion.names.en),
    ...derivedKeys(champion.key),
    ...nicknames,
    ...nicknames.flatMap(derivedKeys),
  ];
  return [...new Set(parts.map(normalizeSearch).filter(Boolean))].join("|");
}

export function matchesChampionSearch(searchText: string, query: string): boolean {
  const needles = searchNeedles(query);
  if (!needles.length) return true;
  return needles.some((needle) => matchesNeedle(searchText, needle));
}

function searchNeedles(query: string): string[] {
  const found = new Set<string>();
  const primary = normalizeSearch(query);
  if (primary) found.add(primary);
  const hangul = qwertyToHangul(query);
  if (hangul) found.add(normalizeSearch(hangul));
  const cho = qwertyChoseong(query);
  if (cho) found.add(normalizeSearch(cho));
  return [...found];
}

function matchesNeedle(searchText: string, needle: string): boolean {
  const tokens = searchText.split("|");
  if (isChoseongOnly(needle)) {
    return tokens.some((token) => isChoseongOnly(token) && token.includes(needle));
  }
  if (needle.length <= 2) {
    return tokens.some((token) => token.startsWith(needle));
  }
  return tokens.some((token) => token.includes(needle));
}

function derivedKeys(value: string): string[] {
  const syllables = hangulSyllables(value);
  const wordHead = value
    .split(/[\s-]+/)
    .map((word) => hangulSyllables(word)[0] ?? "")
    .join("");
  const keys = [choseong(value), wordHead, choseong(wordHead), latinInitials(value)];
  if (syllables.length >= 2) keys.push(syllables.slice(0, 2).join(""));
  if (syllables.length >= 3) keys.push(syllables.slice(0, 3).join(""));
  return keys.filter(Boolean);
}

function hangulSyllables(value: string): string[] {
  const out: string[] = [];
  for (const char of value) {
    const code = char.charCodeAt(0) - 0xac00;
    if (code >= 0 && code <= 11171) out.push(char);
  }
  return out;
}

function isChoseongOnly(value: string): boolean {
  if (!value) return false;
  for (const char of value) {
    const code = char.charCodeAt(0);
    const compat = code >= 0x3131 && code <= 0x314e;
    const lead = code >= 0x1100 && code <= 0x1112;
    if (!compat && !lead) return false;
  }
  return true;
}

function latinInitials(value: string): string {
  const caps = value.match(/[A-Z]/g);
  if (caps && caps.length >= 2) return caps.join("");
  const words = value.split(/[\s-]+/).filter((word) => /^[A-Za-z]/.test(word));
  if (words.length >= 2) return words.map((word) => word[0] ?? "").join("");
  return "";
}
