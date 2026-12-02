import { describe, expect, it } from "vitest";
import { championIconUrl, ddragonCdn, itemIconUrl, unwrapDetail } from "./stats";

describe("ddragonCdn", () => {
  it("uses the patch major.minor", () => {
    expect(ddragonCdn("16.23")).toBe("https://ddragon.leagueoflegends.com/cdn/16.23.1");
  });
});

describe("icons", () => {
  it("uses data dragon when the champion key is known", () => {
    expect(championIconUrl({ id: 1, key: "Annie", iconUrl: "../../../assets/champions/annie.png" }, "16.23")).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/Annie.png",
    );
  });

  it("falls back to community dragon without a key", () => {
    expect(championIconUrl({ id: 1, iconUrl: "../../../assets/champions/annie.png" })).toBe(
      "https://cdn.communitydragon.org/latest/champion/1/square",
    );
  });

  it("builds an item url from the patch", () => {
    expect(itemIconUrl(3118, "16.23")).toBe("https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/3118.png");
  });
});

describe("unwrapDetail", () => {
  it("reads a boxed champion detail", () => {
    const detail = unwrapDetail({
      detail: {
        id: 1,
        name: "애니",
        key: "Annie",
        grade: "B",
        pickRate: 3.6,
        winRate: 50.3,
        augments: [{ name: "전술적 대비", grade: "S", rarity: "gold", pickRate: 1, winRate: 55, iconUrl: null }],
        coreItems: [{ id: 3118, name: "", iconUrl: null }],
        summoners: [{ id: 32, name: "", iconUrl: null }],
        skillOrder: "Q > W > E",
        skills: [{ key: "Q", name: "Q", iconUrl: null }],
      },
    });
    expect(detail?.id).toBe(1);
    expect(detail?.augments).toHaveLength(1);
    expect(detail?.coreItems[0]?.id).toBe(3118);
  });
});
