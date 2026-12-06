import { describe, expect, it } from "vitest";
import { kitchenItemKey, quantityAfterChange, initialCollapsedCategories } from "@/lib/kitchen";

describe("Kitchen quantities", () => {
  it("combines matching item names regardless of case and spacing", () => {
    const quantities = new Map<string, number>();
    for (const name of ["Banana", " banana ", "BANANA"]) {
      const key = kitchenItemKey(name);
      quantities.set(key, (quantities.get(key) ?? 0) + 1);
    }
    expect(quantities.size).toBe(1);
    expect(quantities.get("banana")).toBe(3);
    expect(kitchenItemKey("Green   Peas")).toBe("green peas");
  });
  it("keeps differently sized products separate", () => {
    expect(kitchenItemKey("Rice 5 lb")).not.toBe(kitchenItemKey("Rice 1 lb"));
  });
  it("increases quantity by one", () => {
    expect(quantityAfterChange(2, 1)).toBe(3);
  });
  it("decreases quantity by one", () => {
    expect(quantityAfterChange(3, -1)).toBe(2);
  });
  it("removes the final unit at zero without negative quantities", () => {
    expect(quantityAfterChange(1, -1)).toBe(0);
    expect(quantityAfterChange(0, -1)).toBe(0);
  });
});
import { kitchenCategory } from "@/lib/kitchen";
describe("Kitchen categories", () => {
  it("uses the category chosen by dragging instead of the automatic category", () => {
    expect(kitchenCategory("Bananas", "Vegetables")).toBe("Vegetables");
    expect(kitchenCategory("soy sauce", "Pantry")).toBe("Pantry");
  });
  it("keeps automatic categorization for items without a valid override", () => {
    expect(kitchenCategory("Bananas", null)).toBe("Fruits");
    expect(kitchenCategory("Bananas", "Missing category")).toBe("Fruits");
  });
  it("starts every food category minimized on each page opening", () => {
    const expected = { Fruits: true, Vegetables: true, "Meat & Seafood": true, "Dairy & Eggs": true, "Bakery & Breakfast": true, Frozen: true, Sauces: true, "Spices & Seasonings": true, Pantry: true, "Snacks & Sweets": true, Drinks: true, Other: true };
    const categories = initialCollapsedCategories();
    expect(categories).toEqual(expected);
    categories['Fruits'] = false;
    expect(initialCollapsedCategories()).toEqual(expected);
  });
  it.each([
    ["Bananas", "Fruits"], ["Fresh Alaskan Cod Fillet - 1 lb", "Meat & Seafood"], ["Jewel Large Grade A Eggs", "Dairy & Eggs"],
    ["Jewel White Bread - 16 Oz", "Bakery & Breakfast"], ["Home Run Inn 6 Inch Classic Cheese Pizza", "Frozen"],
    ["Signature Select Rice White Long Grain", "Pantry"], ["Sour Patch Kids Candy Bag 8oz", "Snacks & Sweets"],
    ["Signature Select Apple Juice 96 Fluid Ounce", "Drinks"], ["JIFFY Muffin Mix Blueberry - 7 Oz", "Pantry"], ["Mystery thing", "Other"],
  ])("%s → %s", (name, cat) => expect(kitchenCategory(name)).toBe(cat));
  it.each([
    ["soy sauce", "Sauces"], ["Tomato pasta sauce", "Sauces"], ["Hot pepper sauce", "Sauces"], ["Ketchup", "Sauces"],
    ["Lawry's Seasoned Salt - 8 Oz", "Spices & Seasonings"], ["Slap Ya Mama Original Cajun Barbecue Seasoning - 8 Oz", "Spices & Seasonings"], ["O Organics Ginger Ground - 1.6 Oz", "Spices & Seasonings"], ["Ground black pepper", "Spices & Seasonings"], ["Garlic powder", "Spices & Seasonings"],
    ["Apples Gala Prepacked", "Fruits"], ["Strawberries Prepacked - 1 Lb", "Fruits"], ["Grapes Green Seedless", "Fruits"],
    ["Broccoli Crowns", "Vegetables"], ["Cucumbers Hot House Long English", "Vegetables"], ["Fresh Express Spinach", "Vegetables"], ["Sweet Corn", "Vegetables"], ["Red bell peppers", "Vegetables"], ["Fresh ginger", "Vegetables"],
    ["Chobani Mango Greek Yogurt", "Dairy & Eggs"], ["Lucerne Butter Salted Sweet Cream", "Dairy & Eggs"], ["Signature Select Green Peas Steam In Bag", "Frozen"],
  ])("assigns %s to the separate %s category", (name, category) => expect(kitchenCategory(name)).toBe(category));
});
