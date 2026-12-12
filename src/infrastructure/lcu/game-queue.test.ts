import { describe, expect, it } from "vitest";
import { queueFromGameflow } from "./game-queue";

describe("queueFromGameflow", () => {
  it("reads queue id and mode from gameflow", () => {
    expect(
      queueFromGameflow({
        gameData: { queue: { id: 1700, gameMode: "CHERRY" } },
        map: { gameMode: "CHERRY" },
      }),
    ).toEqual({ queueId: 1700, gameMode: "CHERRY" });
  });

  it("falls back to the map mode", () => {
    expect(queueFromGameflow({ map: { gameMode: "KIWI" } })).toEqual({ queueId: null, gameMode: "KIWI" });
  });
});
