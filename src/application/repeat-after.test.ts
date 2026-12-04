import { describe, expect, it } from "vitest";
import { repeatAfter } from "./repeat-after";

describe("repeatAfter", () => {
  it("runs after the interval and stops when aborted", async () => {
    const pending: Array<{ work: () => void; ms: number }> = [];
    const calls: number[] = [];
    const interrupt = new AbortController();
    repeatAfter(
      1000,
      async () => {
        calls.push(Date.now());
      },
      interrupt.signal,
      () => undefined,
      {
        schedule: (work, ms) => {
          pending.push({ work, ms });
          return pending.length;
        },
        cancel: () => pending.splice(0),
      },
    );
    expect(calls).toEqual([]);
    expect(pending[0]?.ms).toBe(1000);
    pending.shift()?.work();
    await Promise.resolve();
    expect(calls).toHaveLength(1);
    interrupt.abort();
    expect(pending).toEqual([]);
  });

  it("keeps the schedule when work fails", async () => {
    const pending: Array<{ work: () => void }> = [];
    const errors: unknown[] = [];
    repeatAfter(
      50,
      async () => {
        throw new Error("deploy");
      },
      new AbortController().signal,
      (error) => errors.push(error),
      {
        schedule: (work) => {
          pending.push({ work });
          return pending.length;
        },
        cancel: () => undefined,
      },
    );
    pending.shift()?.work();
    await Promise.resolve();
    expect(errors).toEqual([expect.objectContaining({ message: "deploy" })]);
    expect(pending).toHaveLength(1);
  });
});
