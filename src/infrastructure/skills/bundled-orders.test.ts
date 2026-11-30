import { describe, expect, it } from "vitest";
import { BundledSkillOrders } from "./bundled-orders";

describe("BundledSkillOrders", () => {
  it("loads the frozen skill order for a known champion", () => {
    const orders = new BundledSkillOrders().orders();
    expect(orders.get(1)).toBe("Q > W > E");
    expect(orders.size).toBeGreaterThan(100);
  });
});
