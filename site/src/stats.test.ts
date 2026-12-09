import { describe, expect, it } from "vitest";
import {
  championIconUrl,
  ddragonCdn,
  itemIconUrl,
  pinCdragonUrl,
  skillIconUrl,
  unpinCdragonUrl,
  unwrapDetail,
} from "./stats";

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

  it("keeps latest community dragon urls on the live patch", () => {
    const latest = "https://cdn.communitydragon.org/latest/champion/Annie/ability-icon/q";
    const raw = "https://raw.communitydragon.org/latest/game/assets/ux/kiwi/augments/icons/bees_large.png";
    expect(pinCdragonUrl(latest, "16.24", "16.24")).toBe(latest);
    expect(pinCdragonUrl(raw, "16.24", "16.24")).toBe(raw);
    expect(skillIconUrl("Annie", "Q", "16.24", "16.24")).toBe(latest);
  });

  it("pins archived community dragon dumps", () => {
    expect(pinCdragonUrl("https://cdn.communitydragon.org/latest/champion/Annie/ability-icon/q", "16.23", "16.24")).toBe(
      "https://cdn.communitydragon.org/16.23.1/champion/Annie/ability-icon/q",
    );
    expect(pinCdragonUrl("https://raw.communitydragon.org/latest/game/x.png", "16.23", "16.24")).toBe(
      "https://raw.communitydragon.org/16.23/game/x.png",
    );
    expect(skillIconUrl("Annie", "Q", "16.23", "16.24")).toBe(
      "https://cdn.communitydragon.org/16.23.1/champion/Annie/ability-icon/q",
    );
  });

  it("unpins a missing community dragon dump back to latest", () => {
    expect(unpinCdragonUrl("https://cdn.communitydragon.org/16.24.1/champion/Annie/ability-icon/q")).toBe(
      "https://cdn.communitydragon.org/latest/champion/Annie/ability-icon/q",
    );
    expect(unpinCdragonUrl("https://raw.communitydragon.org/16.24/game/assets/ux/kiwi/augments/icons/bees_large.png")).toBe(
      "https://raw.communitydragon.org/latest/game/assets/ux/kiwi/augments/icons/bees_large.png",
    );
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
        augments: [{ id: 1004, name: "전술적 대비", grade: "S", rarity: "gold", pickRate: 1, winRate: 55, iconUrl: null }],
        coreItems: [{ id: 3118, name: "", iconUrl: null }],
        itemBuilds: [
          { id: 3115, sample: 80, items: [{ id: 3115, name: "내셔의 이빨", iconUrl: null }] },
          { id: 6672, sample: 40, items: [{ id: 6672, name: "크라켄 학살자", iconUrl: null }] },
        ],
        summoners: [{ id: 32, name: "", iconUrl: null }],
        skillOrder: "Q > W > E",
        skills: [{ key: "Q", name: "Q", iconUrl: null }],
      },
    });
    expect(detail?.id).toBe(1);
    expect(detail?.augments).toHaveLength(1);
    expect(detail?.augments[0]?.id).toBe(1004);
    expect(detail?.coreItems[0]?.id).toBe(3118);
    expect(detail?.itemBuilds?.map((row) => row.id)).toEqual([3115, 6672]);
  });
});
