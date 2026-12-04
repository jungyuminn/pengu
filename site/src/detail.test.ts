import { describe, expect, it } from "vitest";
import { championDetail, emptyDetail } from "./detail";
import type { SiteDetail } from "./stats";

const detail: SiteDetail = {
  id: 1,
  name: "애니",
  key: "Annie",
  grade: "B",
  pickRate: 3.6,
  winRate: 50.3,
  augments: [
    {
      id: 1004,
      name: "기본으로 돌아가기",
      grade: "S",
      rarity: "gold",
      pickRate: 1,
      winRate: 55,
      iconUrl: null,
    },
  ],
  coreItems: [{ id: 3118, name: "", iconUrl: null }],
  summoners: [],
  skillOrder: "",
  skills: [],
};

describe("championDetail", () => {
  it("puts item and augment hover text on the cards", () => {
    const html = championDetail(detail, "16.23", 12, {
      items: {
        names: new Map([[3118, "악의"]]),
        texts: new Map([[3118, "주문력이 증가합니다."]]),
      },
      augments: new Map([[1004, "궁극기를 사용할 수 없습니다."]]),
    });
    expect(html).toContain('data-tip="악의&#10;주문력이 증가합니다."');
    expect(html).toContain('data-tip="궁극기를 사용할 수 없습니다."');
  });

  it("renders the idle select image when no champion is open", () => {
    expect(emptyDetail()).toContain("select_image.gif");
    expect(emptyDetail()).not.toContain("챔피언을 고르세요");
  });

  it("puts the skill arrow between core items", () => {
    const html = championDetail({
      ...detail,
      coreItems: [
        { id: 3115, name: "", iconUrl: null },
        { id: 3089, name: "", iconUrl: null },
      ],
    }, "16.23", 12, {
      items: {
        names: new Map([[3115, "내셔의 이빨"], [3089, "라바돈의 죽음모자"]]),
        texts: new Map(),
      },
    });
    expect(html).toContain('class="icons sequenced"');
    expect(html).toMatch(/내셔의 이빨[\s\S]*item-arrow[\s\S]*라바돈의 죽음모자/);
  });

  it("splits core rows by the signature item when several builds exist", () => {
    const html = championDetail({
      ...detail,
      itemBuilds: [
        { id: 3115, items: [{ id: 3115, name: "", iconUrl: null }], sample: 80 },
        { id: 6672, items: [{ id: 6672, name: "", iconUrl: null }], sample: 40 },
      ],
    }, "16.23", 12, {
      items: {
        names: new Map([[3115, "내셔의 이빨"], [6672, "크라켄 학살자"]]),
        texts: new Map(),
      },
    });
    expect(html).toContain("내셔의 이빨");
    expect(html).toContain("크라켄 학살자");
    expect(html).not.toContain("<h3>코어 아이템</h3>");
  });

  it("shows unscaled appearances in a separate sample stat", () => {
    const html = championDetail(detail, "16.23", 12, { sample: 50, games: 100 });
    expect(html).toContain("<dt>픽률</dt><dd>3.60%</dd>");
    expect(html).toContain("<dt>표본</dt><dd>50</dd>");
  });

  it("enters with the detail animation and a cacheable skill url", () => {
    const html = championDetail(
      {
        ...detail,
        skillOrder: "Q > W",
        skills: [{ key: "Q", name: "붕괴", iconUrl: "https://cdn.communitydragon.org/latest/champion/Annie/ability-icon/q" }],
      },
      "16.23",
      12,
    );
    expect(html).toContain("detail-enter");
    expect(championDetail(detail, "16.23", 12, {}, false)).not.toContain("detail-enter");
    expect(html).toContain("cdn.communitydragon.org/16.23.1/champion/Annie/ability-icon/q");
    expect(html).not.toContain("communitydragon.org/latest/");
  });
});
