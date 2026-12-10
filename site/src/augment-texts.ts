import { cleanAugmentDescription } from "./clean-augment-description.js";

let loading: Promise<Map<number, string>> | null = null;

export function loadAugmentTexts(): Promise<Map<number, string>> {
  if (!loading) {
    loading = fetchAugmentTexts().catch(() => {
      loading = null;
      return new Map<number, string>();
    });
  }
  return loading;
}

export function augmentNumericId(row: { id?: string | number | null; numericId?: number | null }): number | null {
  if (typeof row.numericId === "number" && Number.isInteger(row.numericId) && row.numericId > 0) {
    return row.numericId;
  }
  if (typeof row.id === "number" && Number.isInteger(row.id) && row.id > 0) return row.id;
  const numeric = Number(row.id);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

export function lookupText(
  id: number | null | undefined,
  fallback: string | null | undefined,
  texts: Map<number, string>,
): string {
  return cleanAugmentDescription((id != null ? texts.get(id) : undefined) || fallback || "");
}

async function fetchAugmentTexts(): Promise<Map<number, string>> {
  const response = await fetch("./augment-descriptions.json");
  if (!response.ok) return new Map();
  const body = (await response.json()) as Record<string, string>;
  const texts = new Map<number, string>();
  for (const [key, value] of Object.entries(body ?? {})) {
    const id = Number(key);
    if (!Number.isInteger(id) || id <= 0 || !value) continue;
    texts.set(id, value);
  }
  return texts;
}
