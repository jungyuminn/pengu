import type { AugmentIcons } from "../../application/ports";
import { getJson } from "../http";
import { augmentIconIndex } from "./augment-icons";

const INDEX_URL =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json";

export class LiveCdragonAugmentIcons implements AugmentIcons {
  private pending: Promise<Map<number, string>> | null = null;

  constructor(private readonly load: () => Promise<unknown> = loadIndex) {}

  fetch(): Promise<Map<number, string>> {
    if (!this.pending) {
      this.pending = this.load()
        .then((raw) => augmentIconIndex(Array.isArray(raw) ? raw : []))
        .catch(() => new Map());
    }
    return this.pending;
  }
}

function loadIndex(): Promise<unknown> {
  return getJson(INDEX_URL);
}
