import type { AugmentStat } from "../../domain/augment";
import { isPersonalSkillAugment, rarityFromLabel } from "../../domain/augment";
import { getJson } from "../http";
import { cdragonAssetUrl } from "./augment-icons";

const KO_URL =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/ko_kr/v1/cherry-augments.json";
const EN_URL =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json";

export interface CherryAugmentRow {
  id?: number;
  augmentNameId?: string;
  nameTRA?: string;
  rarity?: string;
  augmentLargeIconPath?: string;
}

export function mapCherryAugments(koRows: CherryAugmentRow[], enRows: CherryAugmentRow[] = []): AugmentStat[] {
  const enById = new Map(enRows.map((row) => [Number(row.id), row]));
  const augments: AugmentStat[] = [];
  for (const row of koRows) {
    const numericId = Number(row.id);
    if (!Number.isFinite(numericId) || numericId <= 0) continue;
    const rarity = rarityFromLabel(row.rarity);
    if (rarity === "unknown") continue;
    const key = String(row.augmentNameId ?? numericId);
    if (isPersonalSkillAugment({ id: key, numericId })) continue;
    const en = enById.get(numericId);
    const icon = row.augmentLargeIconPath || en?.augmentLargeIconPath;
    augments.push({
      id: key,
      numericId,
      names: {
        ko: row.nameTRA?.trim() || key,
        en: en?.nameTRA?.trim() || key,
      },
      rarity,
      grade: "B",
      pickRate: null,
      winRate: null,
      sample: null,
      iconUrl: icon ? cdragonAssetUrl(icon) : null,
    });
  }
  return augments;
}

export async function fetchCherryAugments(): Promise<AugmentStat[]> {
  const [ko, en] = await Promise.all([getJson<CherryAugmentRow[]>(KO_URL), getJson<CherryAugmentRow[]>(EN_URL)]);
  return mapCherryAugments(Array.isArray(ko) ? ko : [], Array.isArray(en) ? en : []);
}
