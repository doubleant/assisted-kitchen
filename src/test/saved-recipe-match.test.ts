import { describe, expect, it } from "vitest";
import { matchRecipe } from "@/lib/saved-recipe-match";

const recipe = (uses: string[], extras: string[] = []) => ({ name: "R", mealType: "Dinner", timeMinutes: 10, description: "", usesFromOrder: uses, extrasNeeded: extras, steps: [] });

describe("saved recipe matching", () => {
  it("is 100% when kitchen and cart cover every ingredient", () => {
    expect(matchRecipe(recipe(["Eggs", "Spinach"], ["Cheddar cheese"]), ["Large Eggs", "spinach", "cheddar cheese"]).percent).toBe(100);
  });
  it("reports the missing items and percentage", () => {
    const m = matchRecipe(recipe(["Chicken breast", "Rice", "Broccoli", "Soy sauce"]), ["chicken breasts", "rice"]);
    expect(m.percent).toBe(50);
    expect(m.missing).toEqual(["Broccoli", "Soy sauce"]);
  });
  it("counts an ingredient as present whatever quantity the recipe calls for", () => {
    const m = matchRecipe(recipe(["2 cups rice", "3 tablespoons olive oil"], ["4 cloves garlic"]), ["rice", "olive oil", "garlic"]);
    expect(m.percent).toBe(100);
    expect(m.missing).toEqual([]);
  });
  it("ignores how much of an item the kitchen actually has", () => {
    expect(matchRecipe(recipe(["Milk", "Eggs"]), ["Milk (quantity: 1)", "Eggs (quantity: 12)"]).percent).toBe(100);
  });
  it("matches a measured ingredient to a differently named grocery item", () => {
    const m = matchRecipe(
      recipe(["1/2 cup dry long-grain white rice", "1 cup frozen peas and diced carrots", "1 1/2 cups chilled spring water"]),
      ["Signature Select Rice White Long Grain", "Signature Select Green Peas Diced Carrots Steam Bag 12 Oz", "Ice Mountain Spring Water 24-16.9fz"],
    );
    expect(m.percent).toBe(100);
    expect(m.missing).toEqual([]);
  });
  it("ignores fractions and prep words in recipes that are not close matches", () => {
    const m = matchRecipe(
      recipe(["1 ½ cups all-purpose flour", "1 tablespoon white sugar", "¼ teaspoon salt, or more to taste", "3 tablespoons butter, melted", "1 large egg", "2 cups saffron"]),
      ["All Purpose Floor", "Granulated Sugar", "Morton Sea Salt", "Lucerne Butter Salted Sweet Cream", "Eggs"],
    );
    expect(m.missing).toEqual(["2 cups saffron"]);
  });
});
