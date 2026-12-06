import { describe, expect, it } from "vitest";
import { InvalidSample } from "../../domain/collection-match";
import {
  isSgpAuthError, openSgpHistory, sgpMayhemPage, sgpSummaryUrl, SGP_HISTORY_CAP, SGP_HISTORY_PAGE,
  SgpHistory, trySgpPage,
} from "./sgp-history";

function game(id: number, queueId = 2400) {
  return { json: { gameId: id, queueId, gameMode: queueId === 2400 ? "KIWI" : "CLASSIC", gameVersion: "16.23.1" } };
}

describe("SGP match list", () => {
  it("keeps Mayhem ids and pages by 200 up to 1000", () => {
    const rows = Array.from({ length: 200 }, (_, i) => game(i + 1, i % 5 === 0 ? 450 : 2400));
    const page = sgpMayhemPage({ games: rows }, 0);
    expect(page.gameIds).toHaveLength(160);
    expect(page.nextPage).toBe(200);
    expect(page.patches?.[2]).toBe("16.23");
    expect(sgpMayhemPage({ games: rows }, 800).nextPage).toBeNull();
    expect(sgpMayhemPage({ games: rows.slice(0, 10) }, 0).nextPage).toBeNull();
  });

  it("opens only when the client session has an access token", async () => {
    expect(await openSgpHistory(async () => ({}))).toBeNull();
    const sgp = await openSgpHistory(async () => ({ accessToken: "x".repeat(24) }), async () => ({ games: [game(9)] }));
    expect(sgp).toBeInstanceOf(SgpHistory);
    await expect(sgp!.page("p", SGP_HISTORY_CAP)).rejects.toBeInstanceOf(InvalidSample);
    const page = await sgp!.page("abc", 0);
    expect(page.gameIds).toEqual([9]);
    expect(sgpSummaryUrl("a b", 0)).toContain("startIndex=0");
    expect(sgpSummaryUrl("a b", 0)).toContain(`count=${SGP_HISTORY_PAGE}`);
  });

  it("refreshes an expired SGP token and stops paging instead of throwing", async () => {
    expect(isSgpAuthError(new Error("SGP 401"))).toBe(true);
    expect(isSgpAuthError(new Error("SGP 500"))).toBe(false);
    const denied = new SgpHistory("old", async () => { throw new Error("SGP 401"); });
    const empty = await trySgpPage(denied, "p", 200, async () => null);
    expect(empty).toEqual({ page: null, sgp: null });
    const fresh = new SgpHistory("new", async () => ({ games: [game(3)] }));
    const recovered = await trySgpPage(denied, "p", 200, async () => fresh);
    expect(recovered.sgp).toBe(fresh);
    expect(recovered.page?.gameIds).toEqual([3]);
    await expect(trySgpPage(new SgpHistory("old", async () => { throw new Error("SGP 500"); }), "p", 200, async () => null))
      .rejects.toThrow("SGP 500");
  });
});
