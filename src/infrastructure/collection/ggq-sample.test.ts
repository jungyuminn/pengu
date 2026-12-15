import { describe, expect, it } from "vitest";
import { InvalidSample } from "../../domain/collection-match";
import { ggqSample } from "./ggq-sample";
import { accountRef } from "./lcu-sample";

function gqMatch(id = 8) {
  return {
    gameId: id, gameVersion: "16.23.1", platformId: "KR", queueId: 2400, gameMode: "KIWI",
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1, teamId: i < 5 ? 100 : 200, championId: 1 + i, win: i < 5,
      puuid: `p${i}`, riotIdGameName: `N${i}`, riotIdTagline: "KR1",
      profileIcon: i === 0 ? 29 : undefined,
      items: [3006, 3078, 0, 0, 0, 0, 3340],
      playerAugments: [12, 0, 13, 0, 0, 0],
      summonerSpells: [4, 32],
    })),
  };
}

describe("GGQ match mapping", () => {
  it("maps Mayhem rows into the collector sample and peer puuids", () => {
    const { sample, peers } = ggqSample(gqMatch(9));
    expect(sample.gameId).toBe(9);
    expect(sample.players).toHaveLength(10);
    expect(sample.players[0]).toMatchObject({
      championId: 1, win: true, profileIconId: 29, augments: [12, null, 13, null, null, null],
      items: [3006, 3078, null, null, null, null, 3340], spells: [4, 32],
    });
    expect(peers[0]).toEqual([accountRef("p0"), "p0"]);
    expect(peers).toHaveLength(10);
  });

  it("rejects a payload that is not a match", () => {
    expect(() => ggqSample(null)).toThrow(InvalidSample);
  });
});
