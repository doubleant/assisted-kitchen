import { z } from "zod";
import { kitchenItemKey } from "./kitchen";

export type UsageItem = { name: string; item_key: string; units_used: number; last_used_at: string };
export function restockSuggestions(usage: readonly UsageItem[], kitchen: readonly { name: string }[], declinedNames: readonly string[] = []) {
  const present = new Set(kitchen.map((item) => kitchenItemKey(item.name)));
  const declined = new Set(declinedNames.map(kitchenItemKey));
  return usage.filter((item) => item.units_used >= 2 && !present.has(item.item_key) && !declined.has(item.item_key))
    .sort((a, b) => b.units_used - a.units_used || b.last_used_at.localeCompare(a.last_used_at));
}

const suggestionSchema = z.object({
  name: z.string().trim().min(1).max(200),
  reason: z.string().max(1000),
  recipeIdeas: z.array(z.string().max(300)).max(5),
});
export const shoppingAdviceSchema = z.object({
  orderReview: z.string().max(2000),
  sauces: z.array(suggestionSchema).max(8),
  foods: z.array(suggestionSchema).max(8),
});
export type ShoppingAdvice = z.infer<typeof shoppingAdviceSchema>;
export const shoppingAdviceJsonSchema = z.toJSONSchema(shoppingAdviceSchema);