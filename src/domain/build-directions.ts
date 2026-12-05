import { buildEquipment, buildLabels, Style } from "./item-build-catalog";
import { standardVariantBase } from "./item-catalog-id";
import { rawScore } from "./grade-score";

type Bag = { items: number[]; n: number };
type Group = { n: number; sets: Map<string, number> };
export type Outcome = { n: number; wins: number };
const gear = (id: number) => buildEquipment(id) ?? buildEquipment(standardVariantBase(id) ?? -1);
const anchors: Partial<Record<Style, number>> = { [Style.Fighter]: 6610, [Style.Tank]: 3084 };

/** One vote per observed inventory, weighted by its participant count. No slot chronology. */
export function itemDirection(items: readonly number[]): Style {
  const scores = Array<number>(Style.Mixed + 1).fill(0);
  let known = 0;
  let only: Style | undefined;
  for (const id of new Set(items)) {
    const e = gear(id);
    if (e) { scores[e.style]! += e.votes; known++; only = e.style; }
  }
  if (known < 1) return Style.Mixed;
  if (known === 1) return scores[only!]! > 0 ? only! : Style.Mixed;
  const order = [Style.AP, Style.Attack, Style.Lethality, Style.Fighter, Style.Tank, Style.Support]
    .sort((a,b) => scores[b]! - scores[a]!);
  const first = order[0]!, next = order[1]!;
  return scores[first]! >= 3 && scores[first]! - scores[next]! >= 2 ? first : Style.Mixed;
}

function championWinMean(outcomes: Map<Style, Outcome>): number {
  let wins = 0;
  let games = 0;
  for (const row of outcomes.values()) {
    if (row.n > 0) {
      wins += row.wins;
      games += row.n;
    }
  }
  return games > 0 ? wins / games : 0;
}

export function classifyBuilds(bags: Bag[], outcomes?: Map<Style,Outcome>) {
  const groups = new Map<Style, Group>();
  let eligible = 0;
  for (const bag of bags) {
    const items = [...new Set(bag.items.filter(id => gear(id)))].sort((a,b) => a-b);
    if (items.length < 5 || items.length > 6 || !(bag.n > 0)) continue;
    eligible += bag.n;
    const first = itemDirection(items);
    if (first === Style.Mixed) continue;
    const g = groups.get(first) ?? { n: 0, sets: new Map<string, number>() };
    groups.set(first, g);
    g.n += bag.n;
    const key = items.join(",");
    g.sets.set(key, (g.sets.get(key) ?? 0) + bag.n);
  }
  if (outcomes) {
    eligible = 0;
    for (const g of groups.values()) g.n = 0;
    for (const [style, result] of outcomes) {
      eligible += result.n;
      if (style === Style.Mixed) continue;
      const g = groups.get(style) ?? { n: 0, sets: new Map<string,number>() };
      g.n = result.n;
      groups.set(style, g);
    }
  }
  const visible = [...groups].filter(([,g]) => g.n / eligible >= 0.15 || (g.n >= 30 && g.n / eligible >= 0.02));
  const mean = outcomes ? championWinMean(outcomes) : 0;
  return visible
    .sort(([a, g], [b, h]) => {
      if (outcomes) {
        const diff = rawScore(outcomes.get(b)!.wins, h.n, mean) - rawScore(outcomes.get(a)!.wins, g.n, mean);
        if (diff !== 0) return diff;
      }
      return h.n - g.n || a - b;
    })
    .map(([style,g]) => {
      let key = "", count = 0;
      for (const [set, n] of g.sets) {
        if (n > count || (n === count && set < key)) { key = set; count = n; }
      }
      const priority = (id: number) => id === anchors[style] ? 10 : gear(id)?.style === style ? gear(id)!.votes : 0;
      const items = key ? key.split(",").map(Number).sort((a,b) => priority(b)-priority(a) || a-b) : [];
      return { label:buildLabels[style], items, signature:items[0] ?? -(style+1), holders:g.n, eligible,
        ...(outcomes && { pickRate: 100*g.n/eligible, winRate: 100*outcomes.get(style)!.wins/g.n }) };
    });
}
