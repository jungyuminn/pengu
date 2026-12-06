import type { Grade } from "./stats.js";

export const GRADE_ORDER: Grade[] = ["S", "A", "B", "C", "D"];

export function gradeRows<T>(
  items: T[],
  gradeOf: (item: T) => Grade,
  render: (item: T) => string,
): string {
  const html = GRADE_ORDER.map((grade) => {
    const rows = items.filter((item) => gradeOf(item) === grade);
    if (rows.length === 0) return "";
    return `<div class="grade-row" data-grade="${grade}">
      <h3 class="grade-head"><span class="grade-letter">${grade}</span></h3>
      <div class="grade-items">${rows.map(render).join("")}</div>
    </div>`;
  }).join("");
  return html || `<p class="empty">-</p>`;
}
