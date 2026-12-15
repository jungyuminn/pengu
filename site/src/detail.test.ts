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
      iconUrl: "https://cdn.communitydragon.org/latest/champion/Annie/ability-icon/r",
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
        golds: new Map([[3118, 2700]]),
      },
      augments: new Map([[1004, "궁극기를 사용할 수 없습니다."]]),
    });
    expect(html).toContain('data-tip-kind="item"');
    expect(html).toContain('data-tip-title="악의"');
    expect(html).toContain('data-tip="주문력이 증가합니다."');
    expect(html).toContain('data-tip-gold="2700"');
    expect(html).toContain('data-tip-icon="https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/3118.png"');
    expect(html).toContain('data-tip-kind="augment"');
    expect(html).toContain('data-tip-title="기본으로 돌아가기"');
    expect(html).toContain('data-tip="궁극기를 사용할 수 없습니다."');
    expect(html).toContain('data-tip-icon="https://cdn.communitydragon.org/16.23.1/champion/Annie/ability-icon/r"');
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
        golds: new Map(),
      },
    });
    expect(html).not.toContain("구매 순서 아님");
    expect(html).not.toContain("item-arrow");
    expect(html).toMatch(/내셔의 이빨[\s\S]*라바돈의 죽음모자/);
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
        golds: new Map(),
      },
    });
    expect(html).toContain("내셔의 이빨");
    expect(html).toContain("크라켄 학살자");
    expect(html).not.toContain("<h3>아이템 빌드</h3>");
    expect(html).not.toContain("<h3>코어 아이템</h3>");
  });

  it("shows unscaled appearances in a separate sample stat", () => {
    const html = championDetail(detail, "16.23", 12, { sample: 50, games: 100 });
    expect(html).toContain("<dt>픽률</dt><dd>3.60%</dd>");
    expect(html).toContain("<dt>표본</dt><dd>50</dd>");
  });

  it("renders one full inventory per direction, even when legacy options are present", () => {
    const item = (id: number, name: string) => ({ id, name, iconUrl: null });
    const html = championDetail({ ...detail, itemBuilds: [{
      label: "탱커", id: 3084, sample: 80, eligible: 100, pickRate: 80, winRate: 0, items: [
        item(3084, "강철심장"), item(3083, "워모그"), item(3075, "가시 갑옷"), item(3065, "정령의 형상"), item(3143, "란두인"),
      ],
      armorOptions: [item(3075, "가시 갑옷")], mrOptions: [item(3065, "정령의 형상")],
    }] }, "16.23", 1);
    expect(html).not.toContain('build-legend');
    expect(html).not.toContain('build-badge');
    expect(html).toContain('class="build-label">탱커</span>');
    expect(html).toMatch(/승률 <b class="wr-low">0\.00%<\/b>[\s\S]*픽률 80\.00%/);
    expect(html).not.toContain("계열 픽률");
    expect(html).not.toContain("대표 최종 조합");
    expect(html).not.toContain("선택템");
    expect(html).toMatch(/강철심장[\s\S]+워모그[\s\S]+가시 갑옷[\s\S]+정령의 형상[\s\S]+란두인/);
    expect(html).not.toContain("item-arrow");
  });

  it("shows AD instead of the old AD 평타 label", () => {
    const html = championDetail({
      ...detail,
      itemBuilds: [{ label: "AD 평타", id: 3031, sample: 80, eligible: 100, pickRate: 80, winRate: 52, items: [{ id: 3031, name: "무한의 대검", iconUrl: null }] }],
    }, "16.23", 1);
    expect(html).toContain('class="build-label">AD</span>');
    expect(html).not.toContain("AD 평타");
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
    expect(
      championDetail(
        {
          ...detail,
          skillOrder: "Q > W",
          skills: [{ key: "Q", name: "붕괴", iconUrl: "https://cdn.communitydragon.org/latest/champion/Annie/ability-icon/q" }],
        },
        "16.24",
        12,
        { currentPatch: "16.24" },
      ),
    ).toContain("cdn.communitydragon.org/latest/champion/Annie/ability-icon/q");
  });
});
