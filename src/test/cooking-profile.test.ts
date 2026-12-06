import { describe, expect, it } from "vitest";
import { cookingProfileSchema, cookingPreferencesForRecipes } from "@/lib/cooking-profile";
import { mealRequestSchema } from "@/lib/meals";

describe("Personal cooking needs", () => {
  it("keeps an empty profile optional for existing users", () => {
    const request = mealRequestSchema.parse({ order: "Rice\nMilk", notes: "" });
    expect(request.cookingProfile).toEqual(cookingProfileSchema.parse({}));
    expect(request.cookingProfile.servings).toBeNull();
  });
  it("includes saved cooking needs in recipe requests but omits the user's name", () => {
    const profile = cookingProfileSchema.parse({ name: "Test Cook", servings: 4, maxMinutes: 30, skill: "beginner", allergies: "peanuts", diet: "vegetarian", equipment: "stovetop", goals: "budget meals" });
    const preferences = cookingPreferencesForRecipes(profile);
    expect(preferences).not.toHaveProperty("name");
    const request = mealRequestSchema.parse({ order: "Rice\nMilk", notes: "", cookingProfile: preferences });
    expect(request.cookingProfile.allergies).toBe("peanuts");
    expect(request.cookingProfile.servings).toBe(4);
    expect(request.cookingProfile.maxMinutes).toBe(30);
    expect(request.cookingProfile.skill).toBe("beginner");
    expect(request.cookingProfile.diet).toBe("vegetarian");
    expect(request.cookingProfile.equipment).toBe("stovetop");
  });
  it("rejects invalid household and time values before saving or generating", () => {
    expect(cookingProfileSchema.safeParse({ servings: 0 }).success).toBe(false);
    expect(cookingProfileSchema.safeParse({ servings: 1.5 }).success).toBe(false);
    expect(cookingProfileSchema.safeParse({ maxMinutes: -1 }).success).toBe(false);
  });
});