import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { z } from "zod";
import { mealPlanSchema, mealRequestSchema } from "./meals";
import { cookingPreferencesForRecipes, type CookingProfile } from "./cooking-profile";

export const mealSlots = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;
export const plannedMealSchema = z.object({
  planned_date: z.iso.date(),
  meal_slot: z.enum(mealSlots),
  recipe: mealPlanSchema.shape.meals.element,
  comment: z.string().trim().max(500).default(""),
});
export type PlannedMealInput = z.infer<typeof plannedMealSchema>;

export function mealPlannerRequest(kitchen: readonly { name: string; quantity: number }[], profile: CookingProfile, notes: string) {
  return mealRequestSchema.parse({
    order: kitchen.filter((item) => item.quantity > 0).map((item) => `${item.name} (quantity: ${item.quantity})`).join("\n").slice(0, 5000),
    notes,
    priorityItems: [],
    cookingProfile: cookingPreferencesForRecipes(profile),
  });
}

export function plannerWeek(date: string) {
  const start = startOfWeek(parseISO(date), { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, index) => format(addDays(start, index), "yyyy-MM-dd"));
}