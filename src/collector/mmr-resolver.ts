import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { LocalMmrResolver, resolverRiotId } from "../infrastructure/collection/mmr-resolver-local";
import { IDLE_MS, ResolverApi, ResolverHttpError, ResolverQueue, resolverToken } from "../infrastructure/collection/mmr-resolver-queue";
import { currentGeneration, ResolverStore } from "../infrastructure/collection/mmr-resolver-store";

const usage = "node dist/collector/mmr-resolver.js [--once | --link \"닉네임#태그\"]";

// Node wraps delays greater than a signed 32-bit integer to 1 ms.
async function pause(ms: number, signal: AbortSignal) {
  const until = Date.now() + ms;
  while (Date.now() < until) await wait(Math.min(until - Date.now(), 2_147_483_647), undefined, { signal });
}

async function main(args: string[], signal: AbortSignal) {
  if (args.length === 1 && args[0] === "--help") { console.log(usage); return; }
  const once = args.length === 1 && args[0] === "--once";
  const link = args.length === 2 && args[0] === "--link";
  if (args.length && !once && !link) { console.error(usage); process.exitCode = 1; return; }

  const root = join(process.env.LOCALAPPDATA || homedir(), "PenguCollector");
  const store = new ResolverStore(join(root, "matches.sqlite"));
  const resolver = new LocalMmrResolver(root, store);
  try {
    if (link) {
      try { resolverRiotId(args[1]); }
      catch { console.error(usage); process.exitCode = 1; return; }
      let linked: boolean | null = null;
      const result = await resolver.resolve(args[1], null, signal, value => { linked = value; });
      if (!signal.aborted) {
        console.log(JSON.stringify({ linked, ...result }));
        if (result.state === "retry") process.exitCode = 2;
      }
      return;
    }

    let token: string;
    try { token = resolverToken(root); }
    catch { console.error("MMR 조회 토큰 파일 또는 PENGU_MMR_RESOLVER_TOKEN을 설정하세요."); process.exitCode = 1; return; }
    const queue = new ResolverQueue(new ResolverApi(token), resolver, () => currentGeneration(root));
    let failures = 0;
    while (!signal.aborted) {
      let delay: number;
      try {
        const tick = await queue.tick(signal);
        delay = tick.delay;
        failures = 0;
        if (once) {
          console.log(tick.state);
          if (tick.state === "retry" || tick.state === "offline") process.exitCode = 2;
        }
      } catch (error) {
        if (signal.aborted) break;
        delay = Math.max(Math.min(300_000, IDLE_MS * 2 ** Math.min(failures++, 5)),
          error instanceof ResolverHttpError ? error.delay : 0);
        // Never log HTTP bodies, headers, request objects or arbitrary exceptions.
        const reason = error instanceof ResolverHttpError ? `HTTP ${error.status}` : "로컬 스냅샷 또는 연결 오류";
        console.error(once ? `MMR 조회 대기열: ${reason}` : `MMR 조회 대기열: ${reason}, ${Math.ceil(delay / 1000)}초 후 재시도`);
        if (once) process.exitCode = 2;
      }
      if (once || signal.aborted) break;
      await pause(delay, signal);
    }
  } finally { store.close(); }
}

if (require.main === module) {
  const stop = new AbortController();
  const abort = () => stop.abort();
  process.once("SIGINT", abort);
  process.once("SIGTERM", abort);
  main(process.argv.slice(2), stop.signal).catch(() => {
    if (!stop.signal.aborted) { console.error("로컬 MMR 조회기를 실행하지 못했습니다."); process.exitCode = 1; }
  }).finally(() => {
    process.off("SIGINT", abort);
    process.off("SIGTERM", abort);
  });
}
