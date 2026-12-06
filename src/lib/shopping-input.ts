import type { CookingProfile } from "./cooking-profile";
import { cookingPreferencesForRecipes } from "./cooking-profile";

// Keep complete items within each budget rather than cutting JSON or dropping dietary restrictions.
function sample<T>(items: T[], characterBudget: number): T[] {
  const selected: T[] = [];
  let used = 2;
  for (const item of items) {
    const size = JSON.stringify(item).length + 1;
    if (used + size > characterBudget) continue;
    selected.push(item);
    used += size;
  }
  return selected;
}

function recipeBrief(recipe: unknown) {
  const r = (recipe ?? {}) as {
    name?: unknown;
    ingredients?: unknown;
    usesFromOrder?: unknown;
    extrasNeeded?: unknown;
  };
  const ingredients = [r.ingredients, r.usesFromOrder, r.extrasNeeded]
    .flatMap((value) => (Array.isArray(value) ? value : []))
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.slice(0, 200));
  return {
    name: typeof r.name === "string" ? r.name.slice(0, 200) : "",
    ingredients: [...new Set(ingredients)].slice(0, 20),
  };
}

export function shoppingInput(data: {
  kitchen: { name: string; quantity: number }[];
  orders: { items: string[] }[];
  profile: CookingProfile;
  shopping: { name: string }[];
  declines: { name: string }[];
  plans: { recipe: unknown }[];
  favorites: { recipe: unknown }[];
}): string {
  return JSON.stringify({
    scope:
      "Kitchen and history are bounded samples. Describe only the supplied evidence; do not assume it represents the person's complete diet.",
    currentKitchen: sample(data.kitchen, 8000),
    recentGroceryOrders: sample(
      data.orders.slice(0, 10).map((order) => sample(order.items.slice(0, 50), 1500)),
      4000,
    ),
    savedCookingNeeds: cookingPreferencesForRecipes(data.profile),
    shoppingList: sample(
      data.shopping.map((item) => item.name),
      2000,
    ),
    declinedItems: sample(
      data.declines.map((item) => item.name),
      2500,
    ),
    upcomingPlannedMeals: sample(
      data.plans.map((item) => recipeBrief(item.recipe)),
      1500,
    ),
    favoriteDishes: sample(
      data.favorites.map((item) => recipeBrief(item.recipe)),
      1500,
    ),
  });
}
