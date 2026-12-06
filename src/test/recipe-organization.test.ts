import { describe, expect, it } from "vitest";
import { highlightKey, recipeCategory, recipeFromTitle } from "@/lib/recipe-organization";

describe("favorite recipe categories", () => {
  it("groups snacks", () => expect(recipeCategory(recipeFromTitle("Popcorn"))).toBe("Snacks"));
  it("groups drinks including saved drink kinds", () => expect(recipeCategory(recipeFromTitle("Berry blend"), "drink")).toBe("Drinks"));
  it("groups desserts", () => expect(recipeCategory(recipeFromTitle("Chocolate brownies"))).toBe("Dessert"));
  it("groups meals", () => expect(recipeCategory(recipeFromTitle("Chicken with rice"))).toBe("Meals"));
});
describe("highlights", () => {
  it("uses the same identity across recipe sources", () => expect(highlightKey({ name: "  Chicken   Soup " })).toBe(highlightKey({ name: "chicken soup" })));
  it("keeps different dishes separate", () => expect(highlightKey({ name: "Chicken soup" })).not.toBe(highlightKey({ name: "Tomato soup" })));
});