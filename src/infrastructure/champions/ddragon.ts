import type { ChampionStat } from "../../domain/champion";
import { getJson } from "../http";
import { bundledChampionIconUrl } from "./bundled-icons";

interface DDragonChampionFile {
  data?: Record<string, { key?: string; id?: string; name?: string }>;
}

export function mapChampionIdentity(
  koData: DDragonChampionFile["data"],
  enData: DDragonChampionFile["data"] = {},
): ChampionStat[] {
  const enByKey = new Map(Object.values(enData ?? {}).map((row) => [String(row.key ?? ""), row]));
  return Object.values(koData ?? {}).flatMap((row) => {
    const id = Number(row.key);
    const key = row.id?.trim() ?? "";
    if (!Number.isFinite(id) || id <= 0 || !key) return [];
    const en = enByKey.get(String(row.key ?? ""));
    return [
      {
        id,
        key,
        names: { ko: row.name || key, en: en?.name || key },
        title: "",
        iconUrl: bundledChampionIconUrl(key),
        grade: "B",
        pickRate: null,
        winRate: null,
      },
    ];
  });
}

export async function fetchChampionIdentity(): Promise<ChampionStat[]> {
  const versions = await getJson<string[]>("https://ddragon.leagueoflegends.com/api/versions.json");
  const version = versions[0];
  if (!version) return [];
  const [ko, en] = await Promise.all([
    getJson<DDragonChampionFile>(`https://ddragon.leagueoflegends.com/cdn/${version}/data/ko_KR/champion.json`),
    getJson<DDragonChampionFile>(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`),
  ]);
  return mapChampionIdentity(ko.data, en.data);
}
