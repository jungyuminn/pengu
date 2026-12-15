import { formatItemText } from "./item-text.js";
import { currentLocale } from "./locale.js";
import { ddragonCdn } from "./stats.js";

export interface ItemCatalog {
  names: Map<number, string>;
  texts: Map<number, string>;
  golds: Map<number, number>;
}

let loading: Promise<ItemCatalog> | null = null;
let loadedKey = "";

function catalogKey(patch: string): string {
  return `${patch}:${currentLocale()}`;
}

export function itemLabel(item: { id?: number | null; name?: string }, names: Map<number, string>): string {
  const catalog = item.id != null ? names.get(item.id) : undefined;
  if (catalog) return catalog;
  const raw = item.name?.trim() ?? "";
  if (raw && !/^\d+$/.test(raw)) return raw;
  return raw || (item.id != null ? String(item.id) : "");
}

export function itemTip(
  item: { id?: number | null; name?: string; description?: string | null },
  catalog: ItemCatalog,
): string {
  const name = itemLabel(item, catalog.names);
  const description = (item.id != null ? catalog.texts.get(item.id) : undefined) || item.description || "";
  return [name, description].filter(Boolean).join("\n");
}

export function emptyItemCatalog(): ItemCatalog {
  return { names: new Map(), texts: new Map(), golds: new Map() };
}

export function loadItemNames(patch: string): Promise<Map<number, string>> {
  return loadItemCatalog(patch).then((catalog) => catalog.names);
}

export function loadItemCatalog(patch: string): Promise<ItemCatalog> {
  const key = catalogKey(patch);
  if (loading && loadedKey === key) return loading;
  loadedKey = key;
  const request = fetchItemCatalog(patch)
    .then((catalog) => (loadedKey === key ? catalog : loadItemCatalog(patch)))
    .catch(() => {
      if (loadedKey !== key) return loadItemCatalog(patch);
      loading = null;
      loadedKey = "";
      return emptyItemCatalog();
    });
  loading = request;
  return request;
}

async function fetchItemCatalog(patch: string): Promise<ItemCatalog> {
  const locale = currentLocale() === "en" ? "en_US" : "ko_KR";
  const response = await fetch(`${ddragonCdn(patch)}/data/${locale}/item.json`);
  if (!response.ok) return emptyItemCatalog();
  const body = (await response.json()) as {
    data?: Record<
      string,
      {
        name?: string;
        plaintext?: string;
        description?: string;
        stats?: Record<string, number>;
        gold?: { total?: number };
      }
    >;
  };
  const names = new Map<number, string>();
  const texts = new Map<number, string>();
  const golds = new Map<number, number>();
  for (const [id, row] of Object.entries(body.data ?? {})) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric) || numeric <= 0) continue;
    if (row?.name) names.set(numeric, row.name);
    const blurb = formatItemText(row ?? {});
    if (blurb) texts.set(numeric, blurb);
    const gold = Number(row?.gold?.total);
    if (Number.isFinite(gold) && gold > 0) golds.set(numeric, gold);
  }
  return { names, texts, golds };
}
