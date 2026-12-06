import { describe, expect, it } from "vitest";
import { mealPlannerRequest, plannedMealSchema, plannerWeek } from "@/lib/meal-planning";
import { cookingProfileSchema } from "@/lib/cooking-profile";

describe("Private kitchen meal planning", () => {
  const recipe = { name: "Rice bowl", mealType: "Dinner", timeMinutes: 20, description: "Simple bowl", usesFromOrder: ["Rice"], extrasNeeded: [], steps: ["Cook rice."] };
  it("generates from groceries currently in the kitchen with their quantities", () => {
    const request = mealPlannerRequest([{ name: "Rice", quantity: 2 }, { name: "Eggs", quantity: 4 }, { name: "Milk", quantity: 0 }], cookingProfileSchema.parse({}), "");
    expect(request.order).toBe("Rice (quantity: 2)\nEggs (quantity: 4)");
  });
  it("preserves cooking restrictions without sending the personal name", () => {
    const request = mealPlannerRequest([{ name: "Rice", quantity: 2 }], cookingProfileSchema.parse({ name: "Private name", allergies: "Peanuts", diet: "Vegetarian" }), "Quick dinners");
    expect(request.cookingProfile.allergies).toBe("Peanuts");
    expect(request.cookingProfile.diet).toBe("Vegetarian");
    expect(request.cookingProfile.name).toBe("");
  });
  it("saves the complete recipe with its selected date and meal", () => {
    const saved = plannedMealSchema.parse({ planned_date: "2026-11-28", meal_slot: "Dinner", recipe });
    expect(saved).toEqual({ planned_date: "2026-11-28", meal_slot: "Dinner", recipe, comment: "" });
    recipe.steps.push("Serve warm.");
    expect(saved.recipe.steps).toEqual(["Cook rice."]);
  });
  it("saves a trimmed comment with the planned meal", () => {
    expect(plannedMealSchema.parse({ planned_date: "2026-11-28", meal_slot: "Dinner", recipe, comment: "  double the garlic  " }).comment).toBe("double the garlic");
  });
  it("rejects a comment longer than 500 characters", () => {
    expect(plannedMealSchema.safeParse({ planned_date: "2026-11-28", meal_slot: "Dinner", recipe, comment: "x".repeat(501) }).success).toBe(false);
  });
  it("rejects an invalid calendar date", () => {
    expect(plannedMealSchema.safeParse({ planned_date: "2026-02-30", meal_slot: "Lunch", recipe }).success).toBe(false);
  });
  it("shows seven dates across a month boundary", () => {
    expect(plannerWeek("2026-11-28")).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
  });
});