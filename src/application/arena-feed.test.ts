import { describe, expect, it } from "vitest";
import { buildArenaFeed } from "./arena-feed";

describe("buildArenaFeed", () => {
  it("keeps the full champion roster and marks first-place counts", () => {
    const feed = buildArenaFeed(
      {
        puuid: "p",
        gameName: "펭귄",
        tagLine: "KR1",
        profileIconId: 29,
        wins: [
          { gameId: 3, playedAt: 30, championId: 22 },
          { gameId: 2, playedAt: 20, championId: 81 },
          { gameId: 1, playedAt: 10, championId: 22 },
        ],
        seen: [1, 2, 3, 4],
        matches: [
          { gameId: 4, playedAt: 40, championId: 1, placement: 3, kills: 2, deaths: 4, assists: 5, augmentIds: [32] },
          { gameId: 3, playedAt: 30, championId: 22, placement: 1, kills: 8, deaths: 2, assists: 6, augmentIds: [] },
        ],
      },
      [
        { id: 1, names: { ko: "애니", en: "Annie" }, iconUrl: "annie.png" },
        { id: 22, names: { ko: "애쉬", en: "Ashe" }, iconUrl: "ashe.png" },
        { id: 81, names: { ko: "이즈", en: "Ezreal" }, iconUrl: "ez.png" },
      ] as never,
      [{ numericId: 32, names: { ko: "유레카", en: "Eureka" } }] as never,
      new Map([[32, "eureka.png"]]),
    );
    expect(feed.totalWins).toBe(3);
    expect(feed.ownedChampions).toBe(2);
    expect(feed.champions.map((row) => [row.name, row.wins])).toEqual([
      ["애니", 0],
      ["애쉬", 2],
      ["이즈", 1],
    ]);
    expect(feed.account?.gameName).toBe("펭귄");
    expect(feed.games).toBe(2);
    expect(feed.matches.map((row) => [row.championName, row.placement, row.first, row.augments[0]?.name])).toEqual([
      ["애니", 3, false, "유레카"],
      ["애쉬", 1, true, undefined],
    ]);
  });
});
