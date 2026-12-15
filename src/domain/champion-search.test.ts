import { describe, expect, it } from "vitest";
import { championSearchText, matchesChampionSearch } from "./champion-search";

describe("champion search", () => {
  const tahm = championSearchText({
    id: 223,
    key: "TahmKench",
    names: { ko: "탐 켄치", en: "TahmKench" },
  });
  const yi = championSearchText({
    id: 11,
    key: "MasterYi",
    names: { ko: "마스터 이", en: "MasterYi" },
  });
  const tf = championSearchText({
    id: 4,
    key: "TwistedFate",
    names: { ko: "트위스티드 페이트", en: "TwistedFate" },
  });

  it("matches hangul without spaces, initials and english", () => {
    expect(matchesChampionSearch(tahm, "탐켄치")).toBe(true);
    expect(matchesChampionSearch(tahm, "ㅌㅋㅊ")).toBe(true);
    expect(matchesChampionSearch(tahm, "\u1110\u110F\u110E")).toBe(true);
    expect(matchesChampionSearch(tahm, "tahmkench")).toBe(true);
    expect(matchesChampionSearch(tahm, "탐켄")).toBe(true);
  });

  it("matches nicknames and master yi initials", () => {
    expect(matchesChampionSearch(yi, "마이")).toBe(true);
    expect(matchesChampionSearch(yi, "ㅁㅅㅌㅇ")).toBe(true);
    expect(matchesChampionSearch(yi, "ㅁㅇ")).toBe(true);
    expect(matchesChampionSearch(yi, "masteryi")).toBe(true);
    expect(matchesChampionSearch(tf, "트페")).toBe(true);
    expect(matchesChampionSearch(tf, "ㅌㅍ")).toBe(true);
    expect(matchesChampionSearch(tf, "tf")).toBe(true);
    expect(matchesChampionSearch(tf, "twistedfate")).toBe(true);
  });

  it("matches two-syllable shorts and community names", () => {
    const ez = championSearchText({
      id: 81,
      key: "Ezreal",
      names: { ko: "이즈리얼", en: "Ezreal" },
    });
    const ryze = championSearchText({
      id: 13,
      key: "Ryze",
      names: { ko: "라이즈", en: "Ryze" },
    });
    const cait = championSearchText({
      id: 51,
      key: "Caitlyn",
      names: { ko: "케이틀린", en: "Caitlyn" },
    });
    expect(matchesChampionSearch(ez, "이즈")).toBe(true);
    expect(matchesChampionSearch(ez, "ㅇㅈ")).toBe(true);
    expect(matchesChampionSearch(ryze, "이즈")).toBe(false);
    expect(matchesChampionSearch(cait, "케틀")).toBe(true);
    expect(matchesChampionSearch(tf, "페이트")).toBe(true);
  });

  it("treats glued choseong as the two consonants", () => {
    const gragas = championSearchText({
      id: 79,
      key: "Gragas",
      names: { ko: "그라가스", en: "Gragas" },
    });
    const thresh = championSearchText({
      id: 412,
      key: "Thresh",
      names: { ko: "쓰레쉬", en: "Thresh" },
    });
    const garen = championSearchText({
      id: 86,
      key: "Garen",
      names: { ko: "가렌", en: "Garen" },
    });
    expect(matchesChampionSearch(gragas, "ㄳ")).toBe(true);
    expect(matchesChampionSearch(gragas, "ㄱㅅ")).toBe(true);
    expect(matchesChampionSearch(thresh, "ㅅㅅ")).toBe(true);
    expect(matchesChampionSearch(garen, "ㄳ")).toBe(false);
  });

  it("matches 영타 초성 and community shorts", () => {
    const vayne = championSearchText({
      id: 67,
      key: "Vayne",
      names: { ko: "베인", en: "Vayne" },
    });
    const blitz = championSearchText({
      id: 53,
      key: "Blitzcrank",
      names: { ko: "블리츠크랭크", en: "Blitzcrank" },
    });
    const gragas = championSearchText({
      id: 79,
      key: "Gragas",
      names: { ko: "그라가스", en: "Gragas" },
    });
    expect(matchesChampionSearch(vayne, "qd")).toBe(true);
    expect(matchesChampionSearch(blitz, "블츠")).toBe(true);
    expect(matchesChampionSearch(blitz, "블크")).toBe(true);
    expect(matchesChampionSearch(gragas, "글가")).toBe(true);
    expect(matchesChampionSearch(vayne, "블크")).toBe(false);
  });
});

