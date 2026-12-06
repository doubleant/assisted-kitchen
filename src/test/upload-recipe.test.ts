import { describe, expect, it } from "vitest";
import { parseUploadedRecipe } from "@/lib/favorites";

describe("parseUploadedRecipe", () => {
  it("reads name, ingredients and steps from headed text", () => {
    const r = parseUploadedRecipe("Pancakes\nIngredients:\n- 1 cup flour\n- 2 eggs\nInstructions\n1. Mix\n2. Cook");
    expect(r?.name).toBe("Pancakes");
    expect(r?.usesFromOrder).toEqual(["1 cup flour", "2 eggs"]);
    expect(r?.steps).toEqual(["Mix", "Cook"]);
  });
  it("treats lines as ingredients when there are no headings", () => {
    expect(parseUploadedRecipe("Toast\nbread\nbutter")?.usesFromOrder).toEqual(["bread", "butter"]);
  });
  it("rejects a recipe with no ingredients", () => {
    expect(parseUploadedRecipe("Just a title")).toBeNull();
  });
});
