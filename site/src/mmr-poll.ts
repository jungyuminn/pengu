import { requestMmrLookup, type MmrIndex } from "./mmr-data.js";

function pause(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener("abort", cancel); resolve(); }, 3000);
    function cancel() { clearTimeout(timer); reject(signal.reason); }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function awaitMmrLookup(index: MmrIndex, raw: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    const result = await requestMmrLookup(index, raw, signal);
    if (result.state !== "pending" || attempt >= 8) return result;
    await pause(signal);
  }
}
