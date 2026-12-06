import { describe, expect, it } from "vitest";
import { commonMissingItems } from "@/components/shopping-recommendations";

describe("commonMissingItems", () => {
  const orders = [{ items: ["Milk", "Eggs", "Bread"] }, { items: ["Milk", "Eggs"] }, { items: ["Milk"] }];
  it("recommends items bought in 2+ orders that are missing", () => {
    expect(commonMissingItems(orders, [], ["Eggs"]).map((i) => i.name)).toEqual(["Milk"]);
  });
  it("hides items in kitchen, on list or dismissed, and skips one-off buys", () => {
    expect(commonMissingItems(orders, [], ["milk", "EGGS"])).toEqual([]);
  });
});
