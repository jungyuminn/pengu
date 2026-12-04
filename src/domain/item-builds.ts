import { CORE_ITEM_LIMIT, isCoreBagItem } from "./core-items";

export const ITEM_BUILD_LIMIT = 3;
export const ITEM_BUILD_MIN_SHARE = 0.15;
export const ITEM_BUILD_MIN_ITEMS = 2;
export const ITEM_BUILD_JACCARD = 0.34;

export interface ItemBuildCluster {
  items: number[];
  holders: number;
  signature: number;
}

type BagGroup = { items: number[]; n: number };
type Cluster = { members: BagGroup[] };
type Draft = ItemBuildCluster & { counts: Map<number, number> };

export function normalizeItemBag(ids: readonly number[]): number[] {
  const seen = new Set<number>();
  const items: number[] = [];
  for (const id of ids) {
    if (!isCoreBagItem(id) || seen.has(id)) continue;
    seen.add(id);
    items.push(id);
  }
  return items;
}

export function clusterItemBuilds(bags: number[][]): ItemBuildCluster[] {
  const cleaned = bags.map(normalizeItemBag).filter((items) => items.length >= ITEM_BUILD_MIN_ITEMS);
  if (!cleaned.length) return [];
  return clusterItemBuildGroups(groupBags(cleaned));
}

export function clusterItemBuildGroups(groups: Array<{ items: number[]; n: number }>): ItemBuildCluster[] {
  if (!groups.length) return [];
  const clusters = assignClusters(groups);
  mergeCloseClusters(clusters);
  const total = groups.reduce((sum, group) => sum + group.n, 0);
  const ranked = clusters
    .map(toDraft)
    .filter((row) => row.holders / total >= ITEM_BUILD_MIN_SHARE)
    .sort((left, right) => right.holders - left.holders || left.signature - right.signature)
    .slice(0, ITEM_BUILD_LIMIT);
  const kept = ranked.length ? ranked : [toDraft({ members: groups })];
  return withSignatures(kept).map(({ items, holders, signature }) => ({ items, holders, signature }));
}

export function championBuildRows(
  bagsByChampion: Map<number, number[][]>,
): Array<{ champion: number; signature: number; items: number[]; holders: number }> {
  const rows: Array<{ champion: number; signature: number; items: number[]; holders: number }> = [];
  for (const [champion, bags] of bagsByChampion) {
    for (const build of clusterItemBuilds(bags)) {
      rows.push({ champion, signature: build.signature, items: build.items, holders: build.holders });
    }
  }
  return rows;
}

function groupBags(bags: number[][]): BagGroup[] {
  const groups = new Map<string, BagGroup>();
  for (const items of bags) {
    const key = [...items].sort((left, right) => left - right).join(",");
    const group = groups.get(key) ?? { items, n: 0 };
    group.n += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => right.n - left.n);
}

function assignClusters(groups: BagGroup[]): Cluster[] {
  const clusters: Cluster[] = [];
  for (const group of groups) {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < clusters.length; i++) {
      const score = jaccard(group.items, centroidItems(clusters[i]!));
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best >= 0 && (bestScore >= ITEM_BUILD_JACCARD || clusters.length >= 6)) {
      clusters[best]!.members.push(group);
    } else {
      clusters.push({ members: [group] });
    }
  }
  return clusters;
}

function mergeCloseClusters(clusters: Cluster[]): void {
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        if (jaccard(centroidItems(clusters[i]!), centroidItems(clusters[j]!)) < 0.5) continue;
        clusters[i]!.members.push(...clusters[j]!.members);
        clusters.splice(j, 1);
        changed = true;
        break outer;
      }
    }
  }
}

function toDraft(cluster: Cluster): Draft {
  const counts = new Map<number, number>();
  let holders = 0;
  for (const member of cluster.members) {
    holders += member.n;
    for (const id of member.items) counts.set(id, (counts.get(id) ?? 0) + member.n);
  }
  const ranked = [...counts].sort((left, right) => right[1] - left[1] || left[0] - right[0]);
  const frequent = ranked.filter(([, count]) => count >= holders * 0.4).slice(0, CORE_ITEM_LIMIT);
  const items = (frequent.length >= 2 ? frequent : ranked.slice(0, Math.min(4, ranked.length))).map(([id]) => id);
  return { items, holders, signature: items[0] ?? 0, counts };
}

function withSignatures(builds: Draft[]): Draft[] {
  return builds.map((build, index) => {
    let best = build.items[0] ?? 0;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const id of build.items) {
      const here = (build.counts.get(id) ?? 0) / Math.max(1, build.holders);
      let other = 0;
      for (let i = 0; i < builds.length; i++) {
        if (i === index) continue;
        const row = builds[i]!;
        other = Math.max(other, (row.counts.get(id) ?? 0) / Math.max(1, row.holders));
      }
      const score = here - other;
      if (score > bestScore || (score === bestScore && id < best)) {
        bestScore = score;
        best = id;
      }
    }
    return { ...build, signature: best };
  });
}

function centroidItems(cluster: Cluster): number[] {
  return toDraft(cluster).items;
}

function jaccard(left: number[], right: number[]): number {
  if (!left.length || !right.length) return 0;
  const other = new Set(right);
  let hit = 0;
  for (const id of left) if (other.has(id)) hit += 1;
  return hit / (left.length + right.length - hit);
}
