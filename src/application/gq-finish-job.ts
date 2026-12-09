export type GqFinish = "park" | "done" | "advance";

/** After a new patch rewind, a page with no current-patch games is waiting, not finished. */
export function gqFinishJob(added: number, live: number, parkEmpty: boolean): GqFinish {
  if (added > 0) return "advance";
  if (live === 0 && parkEmpty) return "park";
  return "done";
}
