import { describe, expect, it } from "vitest";
import { cookingProfileSchema } from "@/lib/cooking-profile";
import { shoppingInput } from "@/lib/shopping-input";
import { mealRequestSchema } from "@/lib/meals";

describe("Bounded AI context", () => {
  it("bounds a large shopping history without losing dietary exclusions or including a personal name", () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({
      name: `${i} ${"ingredient ".repeat(18)}`,
      quantity: 1,
    }));
    const input = shoppingInput({
      kitchen: rows,
      orders: Array.from({ length: 100 }, () => ({ items: rows.map((r) => r.name) })),
      profile: cookingProfileSchema.parse({
        name: "PRIVATE_PERSON",
        allergies: "peanuts",
        diet: "vegetarian",
      }),
      shopping: rows,
      declines: rows,
      plans: [],
      favorites: [],
    });
    expect(input.length).toBeLessThan(26_000);
    expect(input).not.toContain("PRIVATE_PERSON");
    expect(JSON.parse(input).savedCookingNeeds).toMatchObject({
      allergies: "peanuts",
      diet: "vegetarian",
    });
    expect(JSON.parse(input).currentKitchen.length).toBeGreaterThan(0);
  });

  it("includes actual ingredients from saved recipe snapshots", () => {
    const input = shoppingInput({
      kitchen: [],
      orders: [],
      shopping: [],
      declines: [],
      plans: [],
      profile: cookingProfileSchema.parse({}),
      favorites: [
        { recipe: { name: "Soup", usesFromOrder: ["carrots"], extrasNeeded: ["stock"] } },
      ],
    });
    expect(JSON.parse(input).favoriteDishes[0].ingredients).toEqual(["carrots", "stock"]);
  });

  it("rejects excessive priority count or aggregate size", () => {
    expect(
      mealRequestSchema.safeParse({
        order: "rice",
        notes: "",
        priorityItems: Array(51).fill("rice"),
      }).success,
    ).toBe(false);
    expect(
      mealRequestSchema.safeParse({
        order: "rice",
        notes: "",
        priorityItems: Array(50).fill("x".repeat(200)),
      }).success,
    ).toBe(false);
  });
});
