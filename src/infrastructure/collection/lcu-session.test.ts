import { afterEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_SCOPE_INTERVAL_MS } from "../../domain/collection-scope";
import { LcuHttpError } from "../lcu/request";
import * as lcu from "../lcu/request";
import * as lockfile from "../lcu/lockfile";
import { connectCollectionLcu } from "./lcu-session";

vi.mock("timers/promises", () => ({
  setTimeout: () => Promise.resolve(),
}));

afterEach(() => vi.restoreAllMocks());

describe("collection LCU session", () => {
  it("retries a 429 after relaxing the interval", async () => {
    vi.spyOn(lockfile, "readLockfile").mockResolvedValue({ port: 1, password: "fixture" });
    const request = vi.spyOn(lcu, "lcuRequest")
      .mockRejectedValueOnce(new LcuHttpError(429, "1"))
      .mockResolvedValue({ puuid: "seed" });
    const budget = {
      reserveRequest: vi.fn()
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(5)
        .mockReturnValueOnce(0),
      blockUntil: vi.fn(),
      relaxInterval: vi.fn(() => true),
    };
    const session = await connectCollectionLcu(budget);
    expect(session.puuid).toBe("seed");
    expect(request).toHaveBeenCalledTimes(2);
    expect(budget.relaxInterval).toHaveBeenCalledWith(FALLBACK_SCOPE_INTERVAL_MS);
    expect(budget.blockUntil).toHaveBeenCalledTimes(1);
  });

  it("retries connect EADDRINUSE on the same request", async () => {
    vi.spyOn(lockfile, "readLockfile").mockResolvedValue({ port: 1, password: "fixture" });
    const request = vi.spyOn(lcu, "lcuRequest")
      .mockRejectedValueOnce(new Error("connect EADDRINUSE 127.0.0.1:49439"))
      .mockResolvedValue({ puuid: "seed" });
    const budget = { reserveRequest: vi.fn(() => 0), blockUntil: vi.fn() };
    const session = await connectCollectionLcu(budget);
    expect(session.puuid).toBe("seed");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("retries an LCU timeout on the same request", async () => {
    vi.spyOn(lockfile, "readLockfile").mockResolvedValue({ port: 1, password: "fixture" });
    const request = vi.spyOn(lcu, "lcuRequest")
      .mockRejectedValueOnce(new Error("LCU timeout"))
      .mockResolvedValue({ puuid: "seed" });
    const budget = { reserveRequest: vi.fn(() => 0), blockUntil: vi.fn() };
    const session = await connectCollectionLcu(budget);
    expect(session.puuid).toBe("seed");
    expect(request).toHaveBeenCalledTimes(2);
  });
});
