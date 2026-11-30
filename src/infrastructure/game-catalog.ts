import type { GameCatalog } from "../application/game-catalog";
import { fetchCherryAugments } from "./cdragon/augment-catalog";
import { fetchChampionIdentity } from "./champions/ddragon";

export class RiotGameCatalog implements GameCatalog {
  champions() {
    return fetchChampionIdentity();
  }

  augments() {
    return fetchCherryAugments();
  }
}
