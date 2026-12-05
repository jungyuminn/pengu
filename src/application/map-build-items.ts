/** Transform every item group while preserving absent fields in legacy payloads. */
export function mapBuildItems<A, B>(
  build: { items: A[]; options?: A[]; armorOptions?: A[]; mrOptions?: A[] },
  map: (items: A[]) => B[],
) {
  return {
    items: map(build.items),
    ...(build.options && { options: map(build.options) }),
    ...(build.armorOptions && { armorOptions: map(build.armorOptions) }),
    ...(build.mrOptions && { mrOptions: map(build.mrOptions) }),
  };
}
