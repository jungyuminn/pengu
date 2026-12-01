import { createHash, timingSafeEqual } from "crypto";

export function bearerToken(header: string | undefined): string {
  const value = header?.trim() ?? "";
  const prefix = "Bearer ";
  if (!value.toLowerCase().startsWith(prefix.toLowerCase())) return "";
  return value.slice(prefix.length).trim();
}

export function sameHubToken(expected: string, given: string): boolean {
  const left = createHash("sha256").update(expected).digest();
  const right = createHash("sha256").update(given).digest();
  return timingSafeEqual(left, right);
}
