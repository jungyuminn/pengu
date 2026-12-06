import { readFileSync } from "node:fs";
import { join } from "node:path";
import { retryAfterMs } from "./mmr-resolver-local";
import type { Resolution } from "./mmr-resolver-store";

const BASE = "https://pengu-site.pages.dev/api/mmr";
export const IDLE_MS = 15_000;
interface Job { id: string; lease: string; riotId: string; generation: string }
type Finish = Pick<Job, "id" | "lease"> & Resolution;

export function resolverToken(root: string) {
  const token = process.env.PENGU_MMR_RESOLVER_TOKEN?.trim()
    || readFileSync(join(root, "mmr-resolver.token"), "utf8").trim();
  if (!token || /[\s\x00-\x1f\x7f]/u.test(token)) throw new Error("조회 토큰 설정이 필요합니다.");
  return token;
}

export class ResolverHttpError extends Error {
  constructor(readonly status: number, readonly delay: number) {
    super(`MMR 서버 HTTP ${status}`);
  }
}

export class ResolverApi {
  constructor(private readonly token: string, private readonly transport = fetch) {}

  private async post(route: string, body: unknown, signal: AbortSignal) {
    const res = await this.transport(`${BASE}/${route}`, {
      method: "POST", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const after = res.headers.get("retry-after");
      await res.body?.cancel();
      throw new ResolverHttpError(res.status, after || res.status === 429 ? retryAfterMs(after) : IDLE_MS);
    }
    return res;
  }

  async claim(online: boolean, generation: string, signal: AbortSignal): Promise<Job | null> {
    const res = await this.post("claim", { online, generation }, signal);
    const { job } = await res.json();
    if (job === null) return null;
    if (!job || !["id", "lease", "riotId", "generation"].every(key =>
      typeof job[key] === "string" && job[key].length > 0 && job[key].length <= 256)) {
      throw new Error("잘못된 MMR 대기열 응답입니다.");
    }
    return { id: job.id, lease: job.lease, riotId: job.riotId, generation: job.generation };
  }

  async finish(result: Finish, signal: AbortSignal) {
    const res = await this.post("finish", result, signal);
    await res.body?.cancel();
  }
}

interface Local {
  online(): Promise<boolean>;
  resolve(raw: string, generation: string, signal: AbortSignal): Promise<Resolution>;
}

export class ResolverQueue {
  private pending?: Finish;
  constructor(private readonly api: Pick<ResolverApi, "claim" | "finish">, private readonly local: Local,
    private readonly generation: () => string) {}

  async tick(signal: AbortSignal): Promise<{ state: string; delay: number }> {
    if (!this.pending) {
      const generation = this.generation(), online = await this.local.online();
      const job = await this.api.claim(online, generation, signal);
      if (!job) return { state: online ? "idle" : "offline", delay: IDLE_MS };
      let result: Resolution = { state: "retry" };
      if (online && job.generation === generation && !signal.aborted) {
        try { result = await this.local.resolve(job.riotId, generation, signal); }
        catch { /* do not cache a failure as missing */ }
      }
      this.pending = { id: job.id, lease: job.lease, ...result };
    }
    // On ambiguous delivery, keep exactly this lease and payload. Don't redo an
    // LCU lookup, claim another job or report the old result under a new lease.
    const result = this.pending;
    try { await this.api.finish(result, signal); }
    catch (error) {
      if (!(error instanceof ResolverHttpError) || ![404, 409, 410].includes(error.status)) throw error;
      this.pending = undefined;
      return { state: "expired", delay: IDLE_MS };
    }
    this.pending = undefined;
    return { state: result.state, delay: result.state === "retry" ? IDLE_MS : 1_500 };
  }
}
