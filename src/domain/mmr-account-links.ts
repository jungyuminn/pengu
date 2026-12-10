export function linkedAccountCanonicals(pairs: Iterable<readonly [string, string]>): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (ref: string): string => {
    const above = parent.get(ref);
    if (!above || above === ref) {
      parent.set(ref, ref);
      return ref;
    }
    const root = find(above);
    parent.set(ref, root);
    return root;
  };
  for (const [left, right] of pairs) {
    if (!left || !right || left === right) continue;
    const a = find(left), b = find(right);
    if (a === b) continue;
    const root = a < b ? a : b;
    parent.set(a === root ? b : a, root);
  }
  const canonical = new Map<string, string>();
  for (const ref of parent.keys()) {
    const root = find(ref);
    if (root !== ref) canonical.set(ref, root);
  }
  return canonical;
}

export function remapMmrAccount(account: string | null, canonical: ReadonlyMap<string, string>): string | null {
  if (typeof account !== "string" || !account) return account;
  return canonical.get(account) ?? account;
}
