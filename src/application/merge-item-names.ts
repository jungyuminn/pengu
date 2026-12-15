import { withoutBoots } from "../domain/boots";
import { mapBuildItems } from "./map-build-items";
import type { ChampionDetail, NamedIcon } from "../domain/champion-detail";
import { orderSummonerSpells } from "../domain/summoner-spell";
import type { GearNameIndex } from "./ports";

export function emptyGearNames(): GearNameIndex {
  return {
    itemById: new Map(),
    itemByName: new Map(),
    itemTextById: new Map(),
    itemGoldById: new Map(),
    spellById: new Map(),
    spellByName: new Map(),
  };
}

export function mergeItemNames(detail: ChampionDetail, names: GearNameIndex | null): ChampionDetail {
  if (!names) {
    return {
      ...detail,
      coreItems: withoutBoots(detail.coreItems),
      itemBuilds: namedBuilds(detail, null),
      summoners: orderSummonerSpells(detail.summoners),
    };
  }
  return {
    ...detail,
    coreItems: withoutBoots(detail.coreItems.map((item) => translate(item, names.itemById, names.itemByName, names.itemTextById, names.itemGoldById))),
    itemBuilds: namedBuilds(detail, names),
    startingItems: detail.startingItems.map((item) => translate(item, names.itemById, names.itemByName, names.itemTextById, names.itemGoldById)),
    summoners: orderSummonerSpells(
      detail.summoners.map((item) => translate(item, names.spellById, names.spellByName)),
    ),
  };
}

function namedBuilds(detail: ChampionDetail, names: GearNameIndex | null) {
  return (detail.itemBuilds ?? []).map((build) => {
    const groups = mapBuildItems(build, items => withoutBoots(names
      ? items.map(item => translate(item, names.itemById, names.itemByName, names.itemTextById, names.itemGoldById))
      : items));
    return { ...build, ...groups, id: groups.items.find(item => item.id === build.id)?.id ?? groups.items[0]?.id ?? build.id };
  });
}

function translate(
  item: NamedIcon,
  byId: Map<number, string>,
  byName: Map<string, string>,
  texts?: Map<number, string>,
  golds?: Map<number, number>,
): NamedIcon {
  const named = (item.id != null ? byId.get(item.id) : undefined) || byName.get(item.name);
  const name = named || item.name;
  const id = item.id ?? idForName(byId, name);
  const description = (id != null ? texts?.get(id) : undefined) || item.description || null;
  const gold = (id != null ? golds?.get(id) : undefined) ?? item.gold ?? null;
  return {
    ...item,
    id,
    name,
    description,
    ...(gold != null && gold > 0 ? { gold } : {}),
  };
}

function idForName(byId: Map<number, string>, name: string): number | null {
  if (!name) return null;
  for (const [id, label] of byId) {
    if (label === name) return id;
  }
  return null;
}
