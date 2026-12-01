import type { NamedIcon } from "./champion-detail";

const FLASH_ID = 4;
const FLASH_NAMES = new Set(["점멸", "flash", "闪现"]);

export function isFlash(spell: Pick<NamedIcon, "id" | "name">): boolean {
  if (spell.id === FLASH_ID) return true;
  return FLASH_NAMES.has(spell.name.trim().toLowerCase());
}

export function canonicalSpellPair(left: number, right: number): [number, number] {
  return left <= right ? [left, right] : [right, left];
}

export function topSpellPair(
  rows: Array<{ champion: number; spellA: number; spellB: number; holders: number }>,
  champion: number,
): [number, number] | null {
  let best: { spellA: number; spellB: number; holders: number } | null = null;
  for (const row of rows) {
    if (row.champion !== champion || row.holders <= 0) continue;
    if (
      !best
      || row.holders > best.holders
      || (row.holders === best.holders && (row.spellA < best.spellA || (row.spellA === best.spellA && row.spellB < best.spellB)))
    ) {
      best = row;
    }
  }
  return best ? [best.spellA, best.spellB] : null;
}

export function orderSummonerSpells<T extends Pick<NamedIcon, "id" | "name">>(spells: T[]): T[] {
  if (spells.length < 2) return spells;
  const flashAt = spells.findIndex(isFlash);
  if (flashAt < 0 || flashAt === 1) return spells;
  const next = spells.slice();
  const [flash] = next.splice(flashAt, 1);
  next.splice(1, 0, flash);
  return next;
}

export function spellIdsFromSummoners(spells: ReadonlyArray<Pick<NamedIcon, "id">>): [number, number] | null {
  const ids = spells.flatMap((spell) => (positiveSpellId(spell.id) ? [spell.id] : []));
  if (ids.length < 2) return null;
  return spellSlotIds([ids[0], ids[1]]);
}

export function spellSlotIds(pair: readonly [number, number]): [number, number] {
  const ordered = orderSummonerSpells([
    { id: pair[0], name: "", iconUrl: null },
    { id: pair[1], name: "", iconUrl: null },
  ]);
  const left = ordered[0]?.id;
  const right = ordered[1]?.id;
  return positiveSpellId(left) && positiveSpellId(right) ? [left, right] : [pair[0], pair[1]];
}

function positiveSpellId(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
