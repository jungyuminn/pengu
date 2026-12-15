import { describe, expect, it } from "vitest";
import { profileIconId, profileIconUrl } from "./profile-icon";

describe("profileIconUrl", () => {
  it("builds a CommunityDragon url for a summoner icon id", () => {
    expect(profileIconUrl(29)).toBe("https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/29.png");
    expect(profileIconUrl(0)).toBe("https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/0.png");
  });

  it("skips missing ids", () => {
    expect(profileIconUrl(null)).toBeNull();
    expect(profileIconUrl(undefined)).toBeNull();
    expect(profileIconUrl(-1)).toBeNull();
    expect(profileIconUrl(1.5)).toBeNull();
  });
});

describe("profileIconId", () => {
  it("accepts whole non-negative ids, including zero", () => {
    expect(profileIconId(0)).toBe(0);
    expect(profileIconId("29")).toBe(29);
    expect(profileIconId(-1)).toBeNull();
    expect(profileIconId(1.5)).toBeNull();
    expect(profileIconId(undefined)).toBeNull();
  });
});
