import type { AugmentIcons } from "./ports";

export function preferLocalAugmentIcons(
  local: ReadonlyMap<number, string>,
  live: ReadonlyMap<number, string>,
): Map<number, string> {
  const merged = new Map(live);
  for (const [id, url] of local) {
    if (url) merged.set(id, url);
  }
  return merged;
}

export class PreferLocalAugmentIcons implements AugmentIcons {
  constructor(
    private readonly local: AugmentIcons,
    private readonly live: AugmentIcons,
  ) {}

  async fetch(): Promise<Map<number, string>> {
    const [local, live] = await Promise.all([this.local.fetch(), this.live.fetch()]);
    return preferLocalAugmentIcons(local, live);
  }
}
