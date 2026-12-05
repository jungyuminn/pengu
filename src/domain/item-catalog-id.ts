// Standard items have numbered mode variants. Unique/prismatic IDs (e.g. 66xxxx)
// are separate items, not aliases for an unrelated item with the same suffix.
export function standardVariantBase(id: number): number | undefined {
  const prefix = Math.trunc(id / 10000);
  const base = id % 10000;
  return [22, 32, 77].includes(prefix) && base >= 1000 ? base : undefined;
}
