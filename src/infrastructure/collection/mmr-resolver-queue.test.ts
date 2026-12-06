import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IDLE_MS, ResolverApi, ResolverHttpError, ResolverQueue, resolverToken } from "./mmr-resolver-queue";
import { retryAfterMs } from "./mmr-resolver-local";
import type { Resolution } from "./mmr-resolver-store";

const signal = new AbortController().signal;
const job = { id: "request-key", lease: "claim-A", riotId: "가 나#AbC", generation: "g1" };
const found: Resolution = { state: "found", results: { 0: [1350, 7, 2], 1: [1450, 2, 1] } };
afterEach(() => vi.unstubAllEnvs());

function fixture(online = true, generation = "g1") {
  const api = {
    claim: vi.fn(async (): Promise<typeof job | null> => job),
    finish: vi.fn(async () => {}),
  };
  const local = { online: vi.fn(async () => online), resolve: vi.fn(async () => found) };
  return { api, local, queue: new ResolverQueue(api, local, () => generation) };
}

describe("remote MMR queue", () => {
  it("only sends the protocol fields and bearer token to the fixed production origin", async () => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ job }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const api = new ResolverApi("fixture-token", transport);
    const local = { online: async () => true, resolve: vi.fn(async () => found) };
    const queue = new ResolverQueue(api, local, () => "g1");
    expect(await queue.tick(signal)).toMatchObject({ state: "found" });
    expect(local.resolve).toHaveBeenCalledWith("가 나#AbC", "g1", signal);
    expect(transport.mock.calls.map(([url, opts]) => [url, JSON.parse(String(opts?.body))])).toEqual([
      ["https://pengu-site.pages.dev/api/mmr/claim", { online: true, generation: "g1" }],
      ["https://pengu-site.pages.dev/api/mmr/finish", { id: job.id, lease: job.lease, ...found }],
    ]);
    for (const [, opts] of transport.mock.calls) {
      expect(opts).toMatchObject({ method: "POST", redirect: "error", headers: { authorization: "Bearer fixture-token" } });
    }
  });

  it.each([true, false])("polls politely without LCU work when idle (online=%s)", async online => {
    const { api, local, queue } = fixture(online);
    api.claim.mockResolvedValue(null);
    expect(await queue.tick(signal)).toEqual({ state: online ? "idle" : "offline", delay: 15_000 });
    expect(api.claim).toHaveBeenCalledWith(online, "g1", signal);
    expect(local.resolve).not.toHaveBeenCalled();
    expect(api.finish).not.toHaveBeenCalled();
  });

  it.each([[true, "g2"], [false, "g1"]] as const)("releases unusable jobs as retry without looking up names", async (online, generation) => {
    const { api, local, queue } = fixture(online, generation);
    expect(await queue.tick(signal)).toEqual({ state: "retry", delay: IDLE_MS });
    expect(api.finish).toHaveBeenCalledWith({ id: job.id, lease: job.lease, state: "retry" }, signal);
    expect(local.resolve).not.toHaveBeenCalled();
  });

  it("retries ambiguous delivery and throttled finishes with the original lease, without repeating LCU calls", async () => {
    const { api, local, queue } = fixture();
    api.finish.mockRejectedValueOnce(new TypeError("disconnected"))
      .mockRejectedValueOnce(new ResolverHttpError(429, 120_000));
    await expect(queue.tick(signal)).rejects.toThrow();
    await expect(queue.tick(signal)).rejects.toMatchObject({ delay: 120_000 });
    expect((await queue.tick(signal)).state).toBe("found");
    expect(api.finish.mock.calls[0]).toEqual(api.finish.mock.calls[2]);
    expect(api.claim).toHaveBeenCalledTimes(1);
    expect(local.resolve).toHaveBeenCalledTimes(1);
  });

  it("stops retrying stale leases, and local exceptions don't poison the negative cache", async () => {
    const { api, local, queue } = fixture();
    api.finish.mockRejectedValueOnce(new ResolverHttpError(409, 0));
    expect(await queue.tick(signal)).toEqual({ state: "expired", delay: IDLE_MS });
    local.resolve.mockRejectedValueOnce(new Error("SQLITE_BUSY"));
    expect((await queue.tick(signal)).state).toBe("retry");
    expect(api.claim).toHaveBeenCalledTimes(2);
  });

  it("reports HTTP backoff without response content, supports dates and defaults a missing header", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(new Response("sensitive diagnostic", {
      status: 429, headers: { "Retry-After": "75" },
    }));
    await expect(new ResolverApi("fixture-token", transport).claim(true, "g1", signal))
      .rejects.toMatchObject({ message: "MMR 서버 HTTP 429", status: 429, delay: 75_000 });
    const now = Date.parse("2030-01-01T10:00:00Z");
    expect(retryAfterMs("Tue, 01 Jan 2030 10:03:00 GMT", now)).toBe(180_000);
    expect(retryAfterMs(undefined, now)).toBe(60_000);
  });

  it("reads a trimmed file token or its environment override", () => {
    const root = mkdtempSync(join(tmpdir(), "pengu-mmr-token-"));
    try {
      vi.stubEnv("PENGU_MMR_RESOLVER_TOKEN", "");
      expect(() => resolverToken(root)).toThrow();
      writeFileSync(join(root, "mmr-resolver.token"), "file-value\r\n");
      expect(resolverToken(root)).toBe("file-value");
      vi.stubEnv("PENGU_MMR_RESOLVER_TOKEN", "env-value");
      expect(resolverToken(root)).toBe("env-value");
    } finally { rmSync(root, { force: true, recursive: true }); }
  });
});
