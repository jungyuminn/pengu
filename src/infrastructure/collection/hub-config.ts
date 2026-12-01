import { readFile } from "fs/promises";
import path from "path";

export interface HubConfig {
  token: string;
  listen?: string;
  url?: string;
  pengu?: string;
}

export async function loadHubConfig(dir: string): Promise<HubConfig | null> {
  try {
    const raw = JSON.parse(await readFile(path.join(dir, "hub.json"), "utf8")) as Partial<HubConfig>;
    const token = typeof raw.token === "string" ? raw.token.trim() : "";
    if (!token) return null;
    const listen = typeof raw.listen === "string" ? raw.listen.trim() : "";
    const url = typeof raw.url === "string" ? raw.url.trim().replace(/\/$/, "") : "";
    const pengu = typeof raw.pengu === "string" ? raw.pengu.trim() : "";
    return {
      token,
      ...(listen ? { listen } : {}),
      ...(url ? { url } : {}),
      ...(pengu ? { pengu } : {}),
    };
  } catch {
    return null;
  }
}

export function splitListen(listen: string): { host: string; port: number } {
  const trimmed = listen.trim();
  const last = trimmed.lastIndexOf(":");
  const host = last === -1 ? "127.0.0.1" : trimmed.slice(0, last) || "127.0.0.1";
  const port = Number(last === -1 ? trimmed : trimmed.slice(last + 1));
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("listen 포트가 올바르지 않습니다.");
  return { host, port };
}
