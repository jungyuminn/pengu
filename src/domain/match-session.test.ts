import { describe, expect, it } from "vitest";
import { inActiveMatch, leftActiveMatch } from "./match-session";

describe("match session", () => {
  it("treats live game phases as an active match", () => {
    expect(inActiveMatch("InProgress")).toBe(true);
    expect(inActiveMatch("GameStart")).toBe(true);
    expect(inActiveMatch("Reconnect")).toBe(true);
    expect(inActiveMatch("EndOfGame")).toBe(false);
    expect(inActiveMatch("Lobby")).toBe(false);
  });

  it("detects leaving a live game for post-game or lobby", () => {
    expect(leftActiveMatch("InProgress", "EndOfGame")).toBe(true);
    expect(leftActiveMatch("InProgress", "WaitingForStats")).toBe(true);
    expect(leftActiveMatch("GameStart", "Lobby")).toBe(true);
    expect(leftActiveMatch("InProgress", "InProgress")).toBe(false);
    expect(leftActiveMatch("Lobby", "ChampSelect")).toBe(false);
  });
});
