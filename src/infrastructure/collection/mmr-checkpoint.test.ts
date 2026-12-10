import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MmrCheckpoint } from "./mmr-checkpoint";

const sqlite = process.getBuiltinModule?.("node:sqlite") as typeof import("node:sqlite") | undefined;

describe.skipIf(!sqlite)("MMR skill checkpoint", () => {
  it("replaces a season then upserts only touched accounts", () => {
    const dir = mkdtempSync(join(tmpdir(), "pengu-mmr-ck-"));
    const file = join(dir, "checkpoint.sqlite");
    try {
      const ck = new MmrCheckpoint(file);
      try {
        expect(ck.meta(3)).toBeNull();
        ck.begin();
        ck.replaceSeason(3, new Map([
          ["a", { mu: 26, variance: 1, games: 2, wins: 2 }],
          ["b", { mu: 24, variance: 1, games: 2, wins: 0 }],
        ]), 100, 50);
        ck.upsertSkills(3, new Map([["a", { mu: 27, variance: 0.5, games: 3, wins: 3 }]]), 110);
        ck.commit();
        expect(ck.meta(3)).toEqual({ lastGameId: 110, rebuiltAt: 50 });
        expect(ck.loadSkills(3)).toEqual(new Map([
          ["a", { mu: 27, variance: 0.5, games: 3, wins: 3 }],
          ["b", { mu: 24, variance: 1, games: 2, wins: 0 }],
        ]));
        expect(ck.readSkills(3, ["a", "missing"]).size).toBe(1);
        expect(ck.topLadder(3, 1)).toEqual([{ ref: "a", score: 1580, games: 3, wins: 3 }]);
      } finally { ck.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
