import { describe, expect, it } from "vitest";
import { recipeKey, savedRecipe } from "@/lib/favorites";

const recipe = {
  name: "Banana smoothie", mealType: "Smoothie", timeMinutes: 5,
  description: "A homemade banana drink.", usesFromOrder: ["Banana", "Milk"],
  extrasNeeded: ["Ice"], steps: ["Peel the banana.", "Blend with milk and ice."],
};

describe("Recipe favorites", () => {
  it("retains the full recipe when reopened from saved JSON", () => {
    expect(savedRecipe(JSON.parse(JSON.stringify(recipe)))).toEqual(recipe);
  });
  it("identifies the same recipe consistently to avoid duplicate favorites", () => {
    expect(recipeKey({ ...recipe }, "drink")).toBe(recipeKey(recipe, "drink"));
    expect(recipeKey({ ...recipe, steps: ["Blend with yogurt."] }, "drink")).not.toBe(recipeKey(recipe, "drink"));
  });
  it("keeps meal and drink favorites separate", () => {
    expect(recipeKey(recipe, "meal")).not.toBe(recipeKey(recipe, "drink"));
  });
  it("rejects incomplete saved recipes", () => {
    expect(savedRecipe({ name: "Banana smoothie" })).toBeNull();
  });
});