// Finished equipment observed in Mayhem; Data Dragon 16.23.1. Use exact IDs:
// suffixes alone do not identify mode-specific equipment. Unknown items, recipe
// parts, starters, consumables, boots and vouchers provide no build evidence.
export const buildLabels = ["AP", "AD 평타", "방관", "브루저", "탱커", "서포터", "혼합"] as const;
export const enum Style { AP, Attack, Lethality, Fighter, Tank, Support, Mixed }
export type Defense = "armor" | "mr";
type Equipment = { style: Style; votes: number; defense?: Defense };
const catalog = new Map<number, Equipment>();

function register(style: Style, votes: number, ids: number[], defense?: Defense): void {
  for (const id of ids) catalog.set(id, { style, votes, defense });
}

register(Style.AP, 3, [
  2503, 2510, 2522, 3003, 3040, 3089, 3100, 3102, 3115, 3116, 3118, 3135, 3137,
  3152, 3157, 3165, 4628, 4629, 4633, 4645, 4646, 6653, 6655, 6657, 8010, 123430, 228002,
]);
register(Style.AP, 1, [3146]); // Gunblade also shows up in physical on-hit bags.
register(Style.Attack, 3, [2512, 2523, 3031, 3032, 3046, 3085, 3087, 3094, 3095, 3508, 6673, 6675]);
register(Style.Attack, 4, [3124, 3153, 3302, 6672]);
register(Style.Attack, 1, [3004, 3033, 3036, 3042, 3072, 3091, 3139]);
register(Style.Lethality, 4, [3142, 3179, 3814, 4004, 6695, 6696, 6697, 6698, 6699, 6701, 126697]);
register(Style.Lethality, 2, [6676, 6694]); // Collector can also accompany crit items.
register(Style.Fighter, 4, [3053, 3071, 3078, 3161, 6610, 6631]);
register(Style.Fighter, 2, [2501, 2517, 3039, 3073, 3074, 3181, 3748, 6609, 6692, 226668]);
register(Style.Fighter, 1, [3156, 6333]);
register(Style.Tank, 3, [2525, 3083, 3084, 3119, 3121, 6665, 223069]);
register(Style.Tank, 2, [2502, 3002, 3068, 3075, 3110, 3143, 3742, 6662], "armor");
register(Style.Tank, 2, [2504, 3065, 4401, 6664, 8020], "mr");
register(Style.Support, 3, [
  2065, 2524, 2526, 2530, 3050, 3107, 3109, 3190, 3222, 3504, 4005, 6616, 6617, 6620, 6621, 124011,
]);
register(Style.Mixed, 0, [994403]); // Golden Spatula contributes to every stat line.

export function buildEquipment(id: number): Equipment | undefined {
  return catalog.get(id);
}
