import { describe, expect, it } from "vitest";
import { priorityIngredients, usedPriorityIngredients } from "@/lib/kitchen";
import { mealRequestSchema } from "@/lib/meals";

describe("Recipe ingredient priorities", () => {
  it("highlights only recipes using a selected priority item", () => {
    expect(usedPriorityIngredients(["Bananas", "Milk"], ["Bananas", "Rice"])).toEqual(["Bananas"]);
    expect(usedPriorityIngredients(["Milk"], ["Rice"])).toEqual([]);
    expect(usedPriorityIngredients(["Bananas"], [])).toEqual([]);
  });
  it("matches normalized ingredient names without matching parts of words", () => {
    expect(usedPriorityIngredients(["soy sauce"], [" Soy   Sauce (quantity: 2)"])).toEqual([" Soy   Sauce (quantity: 2)"]);
    expect(usedPriorityIngredients(["milkshake"], ["Milk"])).toEqual([]);
  });
  it("sends all checked ingredients and excludes unchecked ingredients", () => {
    const priorityItems = priorityIngredients([
      { name: "Bananas", is_priority: true },
      { name: "Rice", is_priority: false },
      { name: "Milk", is_priority: true },
    ]);
    expect(priorityItems).toEqual(["Bananas", "Milk"]);
    const request = mealRequestSchema.parse({ order: "Bananas\nRice\nMilk", notes: "", priorityItems });
    expect(request.priorityItems).toEqual(["Bananas", "Milk"]);
  });
  it("stops prioritizing an item when it is unchecked", () => {
    expect(priorityIngredients([{ name: "Bananas", is_priority: false }])).toEqual([]);
  });
  it("keeps normal recipe generation when no items are checked", () => {
    expect(priorityIngredients([])).toEqual([]);
    expect(mealRequestSchema.parse({ order: "Bananas\nRice", notes: "" }).priorityItems).toEqual([]);
  });
});