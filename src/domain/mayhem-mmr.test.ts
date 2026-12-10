import { describe, expect, it } from "vitest";
import { applyMayhemMmr, freezeMmrRatings, replayMayhemMmr, type MmrPlayer } from "./mayhem-mmr";

function game(blueWon = true): MmrPlayer[] {
  return Array.from({ length: 10 }, (_, i) => ({
    participant: i + 1, account: `p${i}`, team: i < 5 ? 100 : 200, win: Number((i < 5) === blueWon),
  }));
}

describe("Mayhem team MMR", () => {
  it("uses equal, opposite first-game changes and counts each participant just once", () => {
    const players = game();
    const ratings = replayMayhemMmr([players]);
    expect(ratings.size).toBe(10);
    for (const { account, win } of players) {
      expect(ratings.get(account!)).toEqual({ score: win ? 1575 : 1425, games: 1, wins: win });
    }
    expect(replayMayhemMmr([players.reverse()])).toEqual(ratings);
  });

  it("shrinks the gain for an expected win and gives an upset more weight", () => {
    const win = game(), loss = game(false);
    // Reference values from the Gaussian CDF and the pre-match variance (including τ²).
    expect(replayMayhemMmr([win, win]).get("p0")?.score).toBe(1615);
    const streak = Array(500).fill(win);
    expect(replayMayhemMmr(streak).get("p0")?.score).toBe(1845);
    const upset = replayMayhemMmr([...streak, loss]);
    expect(upset.get("p0")).toEqual({ score: 1584, games: 501, wins: 500 });
    expect(upset.get("p7")).toEqual({ score: 1416, games: 501, wins: 1 });
  });

  it("applying later games onto saved posteriors matches a full replay", () => {
    const win = game(), loss = game(false);
    const full = replayMayhemMmr([win, win, loss]);
    const skills = new Map();
    applyMayhemMmr(skills, [win, win]);
    applyMayhemMmr(skills, [loss]);
    expect(freezeMmrRatings(skills)).toEqual(full);
  });

  it("updates teammates according to their individual uncertainty, not just the team's result", () => {
    const win = game(), streak = Array(30).fill(win);
    const before = replayMayhemMmr(streak).get("p0")!.score;
    const next = game();
    next[1].account = "new-player";
    const after = replayMayhemMmr([...streak, next]);
    const veteranGain = after.get("p0")!.score - before;
    expect(after.get("new-player")!.score - 1500).toBeGreaterThan(veteranGain);
  });

  const invalidCases: Array<[string, (p: MmrPlayer[]) => void]> = [
    ["short game", p => { p.pop(); }],
    ["extra row", p => { p.push({ ...p[0], account: "extra", participant: 11 }); }],
    ["missing account", p => { p[9].account = null; }],
    ["blank account", p => { p[9].account = "   "; }],
    ["duplicate account across teams", p => { p[9].account = p[0].account; }],
    ["duplicate participant", p => { p[9].participant = p[0].participant; }],
    ["unknown team", p => { p[9].team = 300; }],
    ["6v4", p => { p[9].team = 100; p[9].win = 1; }],
    ["split team result", p => { p[9].win = 1; }],
    ["unknown result", p => { p[9].win = -1; }],
    ["two winning teams", p => { p.forEach(row => row.win = 1); }],
    ["no winning team", p => { p.forEach(row => row.win = 0); }],
  ];
  it.each(invalidCases)("ignores the entire %s without creating or changing any rating", (_label, damage) => {
    const good = game(), bad = game();
    bad[1].account = "only-in-invalid-game";
    damage(bad);
    expect(replayMayhemMmr([bad])).toEqual(new Map());
    expect(replayMayhemMmr([good, bad, good])).toEqual(replayMayhemMmr([good, good]));
  });
});
