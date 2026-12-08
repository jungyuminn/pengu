import { cp, mkdir, writeFile } from "fs/promises";
import path from "path";
import type { StatsSnapshot } from "../domain/augment";
import type { CollectionRates } from "../domain/collection-rates";
import { publishedPatchIndex, type PatchListing, type PublishedPatchIndex } from "../domain/published-patches";
import { applyLocalChampionDetail, applyLocalRates } from "./apply-local-rates";
import { CHAMPION_DETAIL_SCHEMA } from "./champion-detail-freshness";
import { championDetailSkeleton } from "./champion-detail-skeleton";
import type { ChampionDetailLibrary } from "./publish-local-stats";

export async function writePatchChampionBundle(
  rates: CollectionRates,
  snapshot: StatsSnapshot,
  details: ChampionDetailLibrary,
  skillOrders: ReadonlyMap<number, string>,
  outFile: string,
): Promise<void> {
  const listed = new Set(await details.list());
  const ids = [...new Set([...listed, ...snapshot.champions.map((row) => row.id)])];
  const bundle: Record<string, unknown> = {};
  await Promise.all(ids.map(async (id) => {
    const cached = await details.read(id);
    const champ = snapshot.champions.find((row) => row.id === id);
    const base = cached?.detail ?? (champ ? championDetailSkeleton(champ, snapshot.patch) : null);
    if (!base) return;
    bundle[String(id)] = {
      syncedAt: snapshot.syncedAt,
      schema: CHAMPION_DETAIL_SCHEMA,
      detail: applyLocalChampionDetail(base, rates, snapshot, skillOrders),
    };
  }));
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify(bundle));
}

export async function publishPatchArchives(options: {
  penguDir: string;
  currentPatch: string;
  snapshot: StatsSnapshot;
  listings: readonly PatchListing[];
  otherRates: readonly CollectionRates[];
  details: ChampionDetailLibrary;
  skillOrders: ReadonlyMap<number, string>;
}): Promise<PublishedPatchIndex> {
  const index = publishedPatchIndex(options.currentPatch, options.listings);
  await mkdir(options.penguDir, { recursive: true });
  await writeFile(path.join(options.penguDir, "patches.json"), JSON.stringify(index));
  const currentDir = path.join(options.penguDir, "p", options.currentPatch);
  await mkdir(currentDir, { recursive: true });
  await cp(path.join(options.penguDir, "stats.json"), path.join(currentDir, "stats.json"));
  await cp(path.join(options.penguDir, "champions.json"), path.join(currentDir, "champions.json"));
  const known = new Set(index.patches.map((row) => row.patch));
  for (const rates of options.otherRates) {
    if (rates.games <= 0 || !known.has(rates.patch) || rates.patch === options.currentPatch) continue;
    const snapshot = applyLocalRates(options.snapshot, rates, options.snapshot.syncedAt);
    const dir = path.join(options.penguDir, "p", rates.patch);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "stats.json"), JSON.stringify(snapshot));
    await writePatchChampionBundle(
      rates,
      snapshot,
      options.details,
      options.skillOrders,
      path.join(dir, "champions.json"),
    );
  }
  return index;
}
