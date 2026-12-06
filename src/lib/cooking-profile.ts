import { z } from "zod";

export const cookingProfileSchema = z.object({
  name: z.string().trim().max(80).default(""),
  servings: z.number().int().min(1).max(20).nullable().default(null),
  maxMinutes: z.number().int().min(5).max(240).nullable().default(null),
  skill: z.enum(["any", "beginner", "comfortable", "experienced"]).default("any"),
  diet: z.string().trim().max(300).default(""),
  allergies: z.string().trim().max(300).default(""),
  dislikes: z.string().trim().max(300).default(""),
  cuisines: z.string().trim().max(300).default(""),
  equipment: z.string().trim().max(300).default(""),
  goals: z.string().trim().max(500).default(""),
  healthGoals: z.string().trim().max(500).default(""),
});

export type CookingProfile = z.infer<typeof cookingProfileSchema>;

export function cookingPreferencesForRecipes(profile: CookingProfile) {
  const { name: _name, ...preferences } = profile;
  return preferences;
}