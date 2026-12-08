import { createServer, type IncomingMessage, type ServerResponse } from "http";
import type { AddressInfo } from "net";
import { readFile } from "fs/promises";
import path from "path";
import { ingestMatchSample } from "../../application/ingest-match-sample";
import { InvalidSample, type MatchSample } from "../../domain/collection-match";
import { bearerToken, sameHubToken } from "./hub-auth";
import { splitListen, type HubConfig } from "./hub-config";

const MAX_BODY = 1_000_000;

export function serveCollectionHub(options: {
  store: { addMatch(sample: MatchSample, patch: string): boolean };
  config: HubConfig;
  publishedDir: string;
  signal?: AbortSignal;
}): Promise<{ host: string; port: number }> {
  if (!options.config.listen) throw new Error("hub.json에 listen이 필요합니다.");
  const { host, port } = splitListen(options.config.listen);
  const server = createServer((request, response) => {
    void handle(request, response, options.store, options.config.token, options.publishedDir);
  });
  options.signal?.addEventListener("abort", () => server.close(), { once: true });
  return new Promise((resolve, reject) => {
    server.listen(port, host, () => {
      const address = server.address() as AddressInfo | null;
      resolve({ host: address?.address || host, port: address?.port ?? port });
    });
    server.on("error", reject);
  });
}

async function handle(
  request: IncomingMessage,
  response: ServerResponse,
  store: { addMatch(sample: MatchSample, patch: string): boolean },
  token: string,
  publishedDir: string,
) {
  try {
    const url = new URL(request.url ?? "/", "http://hub.local");
    if (!isPublicStatsGet(request.method, url.pathname)
      && !sameHubToken(token, bearerToken(request.headers.authorization))) {
      send(response, 401, { error: "unauthorized" });
      return;
    }
    if (request.method === "GET" && url.pathname === "/health") {
      send(response, 200, { ok: true });
      return;
    }
    if (request.method === "POST" && url.pathname === "/matches") {
      const raw = JSON.parse(await readBody(request));
      send(response, 200, { status: ingestMatchSample(store, raw) });
      return;
    }
    const published = publishedFile(url.pathname);
    if (request.method === "GET" && published) {
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      response.end(await readFile(path.join(publishedDir, published)));
      return;
    }
    send(response, 404, { error: "not-found" });
  } catch (error) {
    if (error instanceof InvalidSample) {
      send(response, 400, { error: error.message });
      return;
    }
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      send(response, 404, { error: "not-found" });
      return;
    }
    send(response, 500, { error: "hub-error" });
  }
}

function isPublicStatsGet(method: string | undefined, pathname: string): boolean {
  return method === "GET" && (pathname === "/health" || publishedFile(pathname) != null);
}

function publishedFile(pathname: string): string | null {
  if (pathname === "/stats.json" || pathname === "/champions.json" || pathname === "/patches.json") {
    return pathname.slice(1);
  }
  const champion = /^\/champions\/(\d+)\.json$/.exec(pathname);
  if (champion) return path.join("champions", `${champion[1]}.json`);
  const archived = /^\/p\/(\d+\.\d+)\/(stats|champions)\.json$/.exec(pathname);
  if (archived) return path.join("p", archived[1], `${archived[2]}.json`);
  return null;
}

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        request.destroy();
        reject(new Error("too-large"));
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}
