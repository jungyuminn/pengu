import { describe, expect, it } from "vitest";
import { mapChampionIdentity } from "./ddragon";

describe("mapChampionIdentity", () => {
  it("maps korean and english names from data dragon files", () => {
    const champs = mapChampionIdentity(
      { Poppy: { key: "1", id: "Poppy", name: "뽀삐" } },
      { Poppy: { key: "1", id: "Poppy", name: "Poppy" } },
    );
    expect(champs).toEqual([
      {
        id: 1,
        key: "Poppy",
        names: { ko: "뽀삐", en: "Poppy" },
        title: "",
        iconUrl: "../../../assets/champions/poppy.png",
        grade: "B",
        pickRate: null,
        winRate: null,
      },
    ]);
  });
});
