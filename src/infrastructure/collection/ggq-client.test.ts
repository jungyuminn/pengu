import { describe, expect, it } from "vitest";
import { GGQ_PAGE_SIZE, gqLinkNextPage, gqNextPage } from "./ggq-client";

function page(version: string, n = GGQ_PAGE_SIZE) {
  return Array.from({ length: n }, () => ({ gameVersion: version }));
}

describe("gqNextPage", () => {
  it("stops on a short page", () => {
    expect(gqNextPage(page("16.23.1", 40), 1, "16.23")).toBeNull();
  });

  it("opens the next page while the current patch is still listed", () => {
    expect(gqNextPage(page("16.23.1"), 1, "16.23")).toBe(2);
  });

  it("stops when a full page has left the current patch", () => {
    expect(gqNextPage(page("16.22.1"), 2, "16.23")).toBeNull();
  });

  it("stops once the oldest match on the page is below the current patch", () => {
    const rows = [...page("16.23.1", 99), { gameVersion: "16.22.1" }];
    expect(gqNextPage(rows, 1, "16.23")).toBeNull();
  });
});

describe("gqLinkNextPage", () => {
  it("keeps opening older pages through page 3", () => {
    expect(gqLinkNextPage(page("16.22.1"), 1)).toBe(2);
    expect(gqLinkNextPage(page("16.22.1"), 2)).toBe(3);
    expect(gqLinkNextPage(page("16.22.1"), 3)).toBeNull();
  });

  it("stops on a short page", () => {
    expect(gqLinkNextPage(page("16.22.1", 40), 1)).toBeNull();
  });
});
