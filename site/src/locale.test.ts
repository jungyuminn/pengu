import { afterEach, describe, expect, it } from "vitest";
import { displayRank, t } from "./copy";
import { applyLocale, asLocale, currentLocale, localizedName } from "./locale";

afterEach(() => applyLocale("ko"));

describe("locale", () => {
  it("treats anything but en as Korean", () => {
    expect(asLocale("en")).toBe("en");
    expect(asLocale("ko")).toBe("ko");
    expect(asLocale("zh")).toBe("ko");
  });

  it("switches copy and champion names", () => {
    expect(currentLocale()).toBe("ko");
    expect(t("nav.stats")).toBe("전체 통계");
    expect(localizedName({ ko: "애니", en: "Annie" })).toBe("애니");
    applyLocale("en");
    expect(t("nav.stats")).toBe("Overall stats");
    expect(t("mmr.title.season", { n: 3 })).toBe("Season 3 Mayhem MMR");
    expect(localizedName({ ko: "애니", en: "Annie" })).toBe("Annie");
    expect(displayRank("실버 III")).toBe("Silver III");
  });
});
