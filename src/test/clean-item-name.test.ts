import { describe, expect, it } from "vitest";
import { cleanItemName, kitchenItemKey, parseGroceryOrder } from "@/lib/kitchen";

describe("cleanItemName", () => {
  it("gives the same product the same name whatever package size is listed", () => {
    expect(kitchenItemKey(cleanItemName("Jewel White Bread - 16 Oz"))).toBe(kitchenItemKey(cleanItemName("jewel white bread")));
    expect(cleanItemName("Ice Mountain Spring Water 24-16.9fz")).toBe("Ice Mountain Spring Water");
  });
  it("keeps descriptive numbers that are not sizes", () => {
    expect(cleanItemName("Home Run Inn 6 Inch Classic Cheese Pizza")).toBe("Home Run Inn 6 Inch Classic Cheese Pizza");
  });
  it("combines the same product listed with different sizes in one order", () => {
    expect(parseGroceryOrder("Rold Gold Pretzels Stick 16oz $3.99\nRold Gold Pretzels Stick")).toEqual([{ name: "Rold Gold Pretzels Stick", quantity: 2 }]);
  });
});
