import type { HistoryPage } from "../../application/collect-matches";
import { versionPatch } from "../../domain/collection-match";
import { mayhemGameId, type LcuGame } from "../lcu/match-mapper";

export function listedMayhemPage(rows: unknown[], nextPage: number | null): HistoryPage {
  const gameIds: number[] = [];
  const patches: Record<number, string> = {};
  for (const row of rows) {
    const id = mayhemGameId(row);
    if (id == null) continue;
    gameIds.push(id);
    const patch = versionPatch((row as LcuGame).gameVersion);
    if (patch) patches[id] = patch;
  }
  return Object.keys(patches).length ? { gameIds, nextPage, patches } : { gameIds, nextPage };
}
