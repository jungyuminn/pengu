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
});
