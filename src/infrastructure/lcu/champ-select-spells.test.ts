import { describe, expect, it, vi } from "vitest";
import { LcuChampSelectSpells } from "./champ-select-spells";

const lock = { port: 1, password: "x" };

describe("LcuChampSelectSpells", () => {
  it("patches only the known selection fields", async () => {
    let patched = false;
    const send = vi.fn(async (_lock: unknown, path: string) => {
      if (path.endsWith("/session")) {
        return {
          localPlayerCellId: 1,
          myTeam: [{
            cellId: 1,
            spell1Id: patched ? 32 : 7,
            spell2Id: 4,
            selectedSkinId: 111000,
            wardSkinId: 1,
          }],
        };
      }
      patched = true;
      return {};
    });
    const spells = new LcuChampSelectSpells(send, async () => lock);

    await expect(spells.setSpells(32, 4)).resolves.toBe(true);
    expect(send).toHaveBeenCalledWith(lock, "/lol-champ-select/v1/session/my-selection", {
      method: "PATCH",
      timeoutMs: 4_000,
      body: { spell1Id: 32, spell2Id: 4, selectedSkinId: 111000, wardSkinId: 1 },
    });
  });

  it("treats a patch as done when the client omits spell ids", async () => {
    const send = vi.fn(async (_lock: unknown, path: string, options?: { method?: string }) => {
      if (options?.method === "PATCH") return {};
      return { localPlayerCellId: 1, myTeam: [{ cellId: 1, selectedSkinId: 8 }] };
    });
    const spells = new LcuChampSelectSpells(send, async () => lock);
    await expect(spells.setSpells(6, 4)).resolves.toBe(true);
  });

  it("accepts flash and ghost in either slot", async () => {
    const send = vi.fn(async () => ({
      localPlayerCellId: 1,
      myTeam: [{ cellId: 1, spell1Id: 4, spell2Id: 6 }],
    }));
    const spells = new LcuChampSelectSpells(send, async () => lock);
    await expect(spells.setSpells(6, 4)).resolves.toBe(true);
    expect(send.mock.calls.some((call) => String(call[1]).includes("my-selection"))).toBe(false);
  });

  it("returns false when the client is missing", async () => {
    const send = vi.fn();
    const spells = new LcuChampSelectSpells(send, async () => null);
    await expect(spells.setSpells(32, 4)).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});
