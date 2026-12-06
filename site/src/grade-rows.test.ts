import { describe, expect, it } from "vitest";
import { gradeRows } from "./grade-rows";
import type { Grade } from "./stats";

describe("gradeRows", () => {
  it("groups items S to D and lays them out in that order", () => {
    const items: Array<{ id: string; grade: Grade }> = [
      { id: "c", grade: "C" },
      { id: "s", grade: "S" },
      { id: "d", grade: "D" },
      { id: "a", grade: "A" },
    ];
    const html = gradeRows(items, (row) => row.grade, (row) => `<span>${row.id}</span>`);
    expect(html.indexOf('data-grade="S"')).toBeLessThan(html.indexOf('data-grade="A"'));
    expect(html.indexOf('data-grade="A"')).toBeLessThan(html.indexOf('data-grade="C"'));
    expect(html.indexOf('data-grade="C"')).toBeLessThan(html.indexOf('data-grade="D"'));
    expect(html).not.toContain('data-grade="B"');
    expect(html).not.toContain("<em>");
    expect(html).toContain("grade-items");
  });

  it("skips empty grades and shows a placeholder when nothing matches", () => {
    expect(gradeRows([], () => "S", () => "")).toBe(`<p class="empty">-</p>`);
  });
});
