import { describe, expect, it } from "vitest";
import { parseGroceryOrder } from "@/lib/kitchen";

describe("parseGroceryOrder", () => {
  it("removes prices from pasted lines", () => {
    expect(parseGroceryOrder("Organic Whole Milk - $3.99\nBananas 2.49\nHass Avocado @ $1.25/ea")).toEqual([
      { name: "Organic Whole Milk", quantity: 1 }, { name: "Bananas", quantity: 1 }, { name: "Hass Avocado", quantity: 1 },
    ]);
  });
  it("combines duplicate items in the order", () => {
    expect(parseGroceryOrder("Eggs $4.99\neggs  $4.99\n2x Eggs")).toEqual([{ name: "Eggs", quantity: 4 }]);
  });
  it("drops receipt totals and fees", () => {
    expect(parseGroceryOrder("Apples $3.00\nSubtotal $3.00\nSales Tax $0.20\nTotal $3.20\nDriver Tip $2")).toEqual([{ name: "Apples", quantity: 1 }]);
  });
});
