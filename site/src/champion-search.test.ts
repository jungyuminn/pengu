import { describe, expect, it } from "vitest";
import { championSearchText, matchesChampionSearch } from "./champion-search";

function search(ko: string, en: string, key: string, id = 1): string {
  return championSearchText({ id, key, names: { ko, en } });
}

describe("champion search clusters", () => {
  it("treats glued choseong as the two consonants", () => {
    const gragas = search("그라가스", "Gragas", "Gragas");
    const thresh = search("쓰레쉬", "Thresh", "Thresh");
    const poppy = search("뽀삐", "Poppy", "Poppy");
    const morgana = search("모르가나", "Morgana", "Morgana");
    const garen = search("가렌", "Garen", "Garen");
    expect(matchesChampionSearch(gragas, "ㄳ")).toBe(true);
    expect(matchesChampionSearch(gragas, "ㄱㅅ")).toBe(true);
    expect(matchesChampionSearch(thresh, "ㅆ")).toBe(true);
    expect(matchesChampionSearch(thresh, "ㅅㅅ")).toBe(true);
    expect(matchesChampionSearch(poppy, "ㅃ")).toBe(true);
    expect(matchesChampionSearch(poppy, "ㅂㅂ")).toBe(true);
    expect(matchesChampionSearch(morgana, "ㄺ")).toBe(true);
    expect(matchesChampionSearch(garen, "ㄳ")).toBe(false);
  });

  it("matches 영타 초성 and community shorts", () => {
    const vayne = search("베인", "Vayne", "Vayne", 67);
    const blitz = search("블리츠크랭크", "Blitzcrank", "Blitzcrank", 53);
    const gragas = search("그라가스", "Gragas", "Gragas", 79);
    expect(matchesChampionSearch(vayne, "qd")).toBe(true);
    expect(matchesChampionSearch(blitz, "블츠")).toBe(true);
    expect(matchesChampionSearch(blitz, "블크")).toBe(true);
    expect(matchesChampionSearch(gragas, "글가")).toBe(true);
    expect(matchesChampionSearch(vayne, "블크")).toBe(false);
  });
});
