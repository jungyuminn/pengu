import { describe, expect, it } from "vitest";
import { bannerTrack } from "./view";
import type { SiteChampion } from "./stats";

function champ(id: number, grade: SiteChampion["grade"]): SiteChampion {
  return {
    id,
    key: `k${id}`,
    names: { ko: `챔${id}`, en: `c${id}` },
    iconUrl: null,
    grade,
    pickRate: 1,
    winRate: 55,
  };
}

describe("bannerTrack", () => {
  it("duplicates S and A faces for a looping strip", () => {
    const html = bannerTrack([champ(1, "S"), champ(2, "A"), champ(3, "B")]);
    expect(html.match(/class="stage-set"/g)).toHaveLength(2);
    expect(html).toContain("img/champion/k1.png");
    expect(html).toContain("img/champion/k2.png");
    expect(html).not.toContain("img/champion/k3.png");
  });
});
