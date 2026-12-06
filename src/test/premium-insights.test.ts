import { describe, expect, it } from "vitest";
import { restockSuggestions } from "@/lib/premium-insights";
import { cookingProfileSchema, cookingPreferencesForRecipes } from "@/lib/cooking-profile";

describe("Premium kitchen insights", () => {
  const usage = [
    { name: "Rice", item_key: "rice", units_used: 7, last_used_at: "2026-11-28T00:00:00Z" },
    { name: "Milk", item_key: "milk", units_used: 3, last_used_at: "2026-11-28T00:00:00Z" },
    { name: "Oil", item_key: "oil", units_used: 1, last_used_at: "2026-11-28T00:00:00Z" },
  ];
  it("recommends missing repeatedly used items, most-used first", () => {
    expect(restockSuggestions(usage, []).map((item) => item.name)).toEqual(["Rice", "Milk"]);
  });
  it("does not restock an item still in the kitchen, ignoring case and whitespace", () => {
    expect(restockSuggestions(usage, [{ name: "  RICE  " }]).map((item) => item.name)).toEqual(["Milk"]);
  });
  it("excludes declined restock items without changing usage", () => {
    expect(restockSuggestions(usage, [], ["  RICE  "]).map((item) => item.name)).toEqual(["Milk"]);
    expect(usage[0]?.units_used).toBe(7);
  });
  it("restores a suggestion when its decline is removed", () => {
    expect(restockSuggestions(usage, [], []).map((item) => item.name)).toEqual(["Rice", "Milk"]);
  });
  it("passes saved health and cooking goals with dietary restrictions, without personal names", () => {
    const preferences = cookingPreferencesForRecipes(cookingProfileSchema.parse({ name: "Private Name", healthGoals: "More fiber", goals: "Quick meals", allergies: "Peanuts", diet: "Vegetarian" }));
    expect(preferences.healthGoals).toBe("More fiber");
    expect(preferences.goals).toBe("Quick meals");
    expect(preferences.allergies).toBe("Peanuts");
    expect(preferences.diet).toBe("Vegetarian");
    expect(preferences).not.toHaveProperty("name");
  });
});