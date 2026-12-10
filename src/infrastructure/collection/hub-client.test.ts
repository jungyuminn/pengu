import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MatchSample } from "../../domain/collection-match";
import { HubMatchRelay } from "./hub-client";

const dirs: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

function sample(id: number): MatchSample {
  return { platform: "KR", gameId: id, version: "16.24.1", queueId: 2400, mode: "KIWI", players: [] };
}

describe("HubMatchRelay", () => {
  it("flushes a leftover outbox without a new match", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "pengu-hub-outbox-"));
    dirs.push(dir);
    const outbox = path.join(dir, "hub-outbox.jsonl");
    await writeFile(outbox, `${JSON.stringify(sample(8))}\n`, "utf8");
    const posted: number[] = [];
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      posted.push((JSON.parse(String(init?.body)) as MatchSample).gameId);
      return new Response(null, { status: 204 });
    });
    const relay = new HubMatchRelay("http://hub", "token", outbox);
    await relay.flush();
    expect(posted).toEqual([8]);
    await expect(readFile(outbox, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });
});
