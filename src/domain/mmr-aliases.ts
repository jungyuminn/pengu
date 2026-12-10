import type { RiotId } from "./riot-id";

// Older Riot IDs can be shorter than the minimum for a newly chosen ID.
// Validate the observed components, not the current rename form's minimum.
export function observedRiotId(raw: unknown): RiotId | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { gameName, tagLine } = raw as Partial<Record<keyof RiotId, unknown>>;
  if (typeof gameName !== "string" || typeof tagLine !== "string") return undefined;
  const name = gameName.trim().normalize("NFC");
  const tag = tagLine.trim().normalize("NFC");
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ]{0,15}$/u.test(name)
      || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N}]{0,4}$/u.test(tag)) return undefined;
  return { gameName: name, tagLine: tag };
}

export function mmrAliasSearchKey(gameName: unknown, tagLine: unknown): string | undefined {
  if (typeof gameName !== "string" || typeof tagLine !== "string") return undefined;
  return `${gameName}#${tagLine}`.normalize("NFKC").toLowerCase().replace(/\s+/gu, "") || undefined;
}
