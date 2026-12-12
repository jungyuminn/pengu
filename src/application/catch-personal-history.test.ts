import { describe, expect, it } from "vitest";
import { CatchPersonalHistory } from "./catch-personal-history";

describe("CatchPersonalHistory", () => {
  it("pulls until a new game is stored", async () => {
    let mark = "old";
    let pulls = 0;
    let changed = 0;
    const catcher = new CatchPersonalHistory(
      {
        mark: async () => mark,
        pull: async () => {
          pulls += 1;
          if (pulls >= 2) mark = "new";
        },
        onChanged: async () => {
          changed += 1;
        },
      },
      1,
      90_000,
      () => 0,
      async () => undefined,
    );

    await catcher.arm();
    expect(pulls).toBe(2);
    expect(changed).toBe(1);
  });

  it("stops retrying after the post-game window", async () => {
    let now = 0;
    let pulls = 0;
    const catcher = new CatchPersonalHistory(
      {
        mark: async () => "same",
        pull: async () => {
          pulls += 1;
        },
        onChanged: async () => {
          throw new Error("history did not change");
        },
      },
      1,
      90_000,
      () => now,
      async () => {
        now = 90_000;
      },
    );

    await catcher.arm();
    expect(pulls).toBe(1);
  });

  it("cancels retries when a new match starts", async () => {
    let pulls = 0;
    const catcher = new CatchPersonalHistory(
      {
        mark: async () => "old",
        pull: async () => {
          pulls += 1;
        },
        onChanged: async () => undefined,
      },
      1,
      90_000,
      () => 0,
      async (_ms, signal) => {
        catcher.cancel();
        if (signal.aborted) return;
      },
    );

    await catcher.arm();
    expect(pulls).toBe(1);
    expect(catcher.running).toBe(false);
  });
});
