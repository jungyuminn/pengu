import { describe, expect, it } from "vitest";
import { isArenaFirst, isArenaQueue } from "./arena";

describe("isArenaQueue", () => {
  it("accepts Arena queue ids and CHERRY mode", () => {
    expect(isArenaQueue(1700)).toBe(true);
    expect(isArenaQueue(1750)).toBe(true);
    expect(isArenaQueue(1740, "CLASSIC")).toBe(true);
    expect(isArenaQueue(450, "CHERRY")).toBe(true);
    expect(isArenaQueue(2400)).toBe(false);
    expect(isArenaQueue(420, "CLASSIC")).toBe(false);
  });
});

describe("isArenaFirst", () => {
  it("treats only team placement 1 as a win", () => {
    expect(isArenaFirst(1)).toBe(true);
    expect(isArenaFirst(2)).toBe(false);
    expect(isArenaFirst(null)).toBe(false);
    expect(isArenaFirst(undefined)).toBe(false);
  });
});
