import { describe, expect, it } from "vitest";
import { armHubRelay } from "./arm-hub-relay";

describe("armHubRelay", () => {
  it("flushes immediately and again after the interval", async () => {
    const pending: Array<{ work: () => void; ms: number }> = [];
    const calls: number[] = [];
    const interrupt = new AbortController();
    armHubRelay(
      {
        flush: async () => {
          calls.push(Date.now());
        },
      },
      interrupt.signal,
      1000,
      {
        schedule: (work, ms) => {
          pending.push({ work, ms });
          return pending.length;
        },
        cancel: () => pending.splice(0),
      },
    );
    await Promise.resolve();
    expect(calls).toHaveLength(1);
    expect(pending[0]?.ms).toBe(1000);
    pending.shift()?.work();
    await Promise.resolve();
    expect(calls).toHaveLength(2);
    interrupt.abort();
  });
});
