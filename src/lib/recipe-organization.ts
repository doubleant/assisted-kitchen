import type { Idea } from "./meals";

export const recipeCategories = ["Meals", "Snacks", "Drinks", "Dessert", "Other"] as const;
export type RecipeCategory = (typeof recipeCategories)[number];

export function recipeCategory(recipe: Idea, kind = "meal"): RecipeCategory {
  const text = `${recipe.mealType} ${recipe.name}`.toLowerCase();
  if (kind === "drink" || /\b(smoothie|juice|lemonade|tea|coffee|mocktail|shake|drink)\b/.test(text)) return "Drinks";
  if (/\b(dessert|cake|cookies?|brownies?|pudding|ice cream|pie|cupcakes?|sweet treat)\b/.test(text)) return "Dessert";
  if (/\b(snacks?|appetizer|dip|bites|crackers|popcorn)\b/.test(text)) return "Snacks";
  if (kind === "meal") return "Meals";
  return "Other";
}

// Identify a dish consistently across full recipes and short recommendation titles.
export function highlightKey(recipe: Pick<Idea, "name">): string {
  return recipe.name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function recipeFromTitle(name: string): Idea {
  return { name, mealType: "Recipe idea", timeMinutes: 0, description: "", usesFromOrder: [], extrasNeeded: [], steps: [] };
}