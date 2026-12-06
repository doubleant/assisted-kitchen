import type { Idea } from "./meals";
import { kitchenItemKey } from "./kitchen";

export type RecipeMatch = { have: string[]; missing: string[]; percent: number };

const ALWAYS_ON_HAND = new Set(["water", "ice", "salt", "pepper", "salt and pepper", "black pepper"]);
const STOP = new Set([
  "fresh", "large", "small", "organic", "of", "and", "chopped", "sliced", "diced", "minced", "ground", "whole", "a", "the",
  // quantities and units: an ingredient counts as present no matter how much the recipe calls for
  "cup", "cups", "tablespoon", "tablespoons", "tbsp", "teaspoon", "teaspoons", "tsp", "ounce", "ounces", "oz",
  "pound", "pounds", "lb", "lbs", "gram", "grams", "g", "kilogram", "kilograms", "kg", "milliliter", "milliliters",
  "ml", "liter", "liters", "litre", "litres", "clove", "cloves", "can", "cans", "package", "packages", "pack",
  "packs", "bunch", "bunches", "head", "heads", "sprig", "sprigs", "pinch", "pinches", "dash", "dashes",
  "stick", "sticks", "slice", "slices", "piece", "pieces", "handful", "handfuls", "jar", "jars", "bag", "bags",
  "bottle", "bottles", "box", "boxes", "canister", "canisters", "piece", "pieces", "serving", "servings",
  // state and qualifier words: "dry long-grain rice" is the same item as "long-grain rice"
  "dry", "dried", "chilled", "frozen", "raw", "cooked", "canned", "unsweetened", "plain", "optional",
  "plus", "more", "taste", "about", "approximately", "roughly", "melted", "softened", "warm", "cold",
  "room", "temperature", "beaten", "divided", "needed", "desired", "shredded", "grated", "granulated",
  // connective words left over from phrases like "salt, or more to taste"
  "or", "to", "as", "for", "in", "with", "if",
]);

function words(name: string): string[] {
  return kitchenItemKey(name)
    .replace(/\bfloor\b/g, "flour")
    .replace(/\(.*?\)/g, " ")
    .replace(/[\d¼½¾⅓⅔⅛⅜⅝⅞]+([/.]\d+)?/g, " ")
    .replace(/\bwhite sugar\b/g, "sugar")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(es|s)$/, ""));
}

/** An ingredient counts as available when every meaningful word of the shorter name appears in the other. */
export function ingredientAvailable(ingredient: string, available: string[]): boolean {
  if (ALWAYS_ON_HAND.has(kitchenItemKey(ingredient))) return true;
  const a = words(ingredient);
  if (!a.length) return true;
  return available.some((item) => {
    const b = words(item);
    if (!b.length) return false;
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    return short.every((w) => long.includes(w));
  });
}

export function matchRecipe(recipe: Idea, available: string[]): RecipeMatch {
  const seen = new Set<string>();
  const ingredients = [...recipe.usesFromOrder, ...recipe.extrasNeeded].filter((i) => {
    const k = kitchenItemKey(i); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const have: string[] = []; const missing: string[] = [];
  for (const i of ingredients) (ingredientAvailable(i, available) ? have : missing).push(i);
  const percent = ingredients.length ? Math.round((have.length / ingredients.length) * 100) : 0;
  return { have, missing, percent };
}
