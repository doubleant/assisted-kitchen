export function kitchenItemKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

const SIZE = /\s*[-|,]?\s*\b\d+(?:[.-]\d+)*\s*(?:fl\.?\s*oz\.?|fluid\s+ounces?|fz|oz|ounces?|lbs?|pounds?|ct|count|pk|pack|rolls?|kg|g|ml)(?![a-z])\.?/gi;

/** Drops package sizes and counts ("- 16 Oz", "24 Count") so the same product always gets the same name. */
export function cleanItemName(name: string): string {
  const cleaned = name.replace(SIZE, " ").replace(/\s*-\s*each\b/gi, " ")
    .replace(/^[\s\-–—•*|·:,.]+|[\s\-–—•*|·:,.]+$/g, "").replace(/\s+/g, " ").trim();
  return cleaned || name.trim().replace(/\s+/g, " ");
}

export function quantityAfterChange(quantity: number, delta: -1 | 1): number {
  return Math.max(0, quantity + delta);
}

export function priorityIngredients(items: readonly { name: string; is_priority: boolean }[]): string[] {
  return items.filter((item) => item.is_priority).map((item) => item.name);
}

export function usedPriorityIngredients(usedIngredients: readonly string[], selectedItems: readonly string[]): string[] {
  const normalized = (name: string) => kitchenItemKey(name).replace(/\(quantity:.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return selectedItems.filter((item) => {
    const selected = normalized(item);
    return selected.length > 0 && usedIngredients.some((ingredient) => {
      const used = normalized(ingredient);
      return used.length > 0 && (` ${used} `.includes(` ${selected} `) || ` ${selected} `.includes(` ${used} `));
    });
  });
}

export const KITCHEN_CATEGORIES = ["Fruits", "Vegetables", "Meat & Seafood", "Dairy & Eggs", "Bakery & Breakfast", "Frozen", "Sauces", "Spices & Seasonings", "Pantry", "Snacks & Sweets", "Drinks", "Other"] as const;
export type KitchenCategory = (typeof KITCHEN_CATEGORIES)[number];

export function isKitchenCategory(value: unknown): value is KitchenCategory {
  return typeof value === "string" && KITCHEN_CATEGORIES.some((category) => category === value);
}

export function initialCollapsedCategories(): Record<string, boolean> {
  return Object.fromEntries(KITCHEN_CATEGORIES.map((category) => [category, true]));
}

// Checked in order: earlier rules win (e.g. "apple juice" is a drink, "blueberry muffin mix" is pantry).
const RULES: [KitchenCategory, string[]][] = [
  ["Drinks", ["juice", "soda", "tea", "coffee", "water", "cola", "lemonade", "drink", "milk"]],
  ["Frozen", ["frozen", "pizza", "waffle", "waffles", "pops", "ice cream", "popsicle", "steam"]],
  ["Snacks & Sweets", ["candy", "gummy", "chips", "pretzels", "pretzel", "cookie", "cookies", "fruit snacks", "chocolate", "frollies", "crackers", "popcorn"]],
  ["Sauces", ["sauce", "sauces", "ketchup", "catsup", "mustard", "mayonnaise", "mayo", "salsa", "pesto", "marinara", "dressing", "dressings", "gravy", "sriracha", "teriyaki"]],
  ["Spices & Seasonings", ["salt", "seasoned salt", "seasoning", "seasonings", "spice", "spices", "ground ginger", "ginger ground", "black pepper", "white pepper", "ground pepper", "pepper ground", "peppercorn", "peppercorns", "chili powder", "garlic powder", "onion powder", "paprika", "cumin", "cinnamon", "nutmeg", "turmeric", "oregano", "italian herbs", "curry powder", "cayenne", "allspice", "cloves"]],
  ["Pantry", ["mix", "rice", "pasta", "broth", "flour", "sugar", "oil", "beans", "cereal", "oats"]],
  ["Bakery & Breakfast", ["bread", "bagel", "bagels", "cupcakes", "cupcake", "muffin", "muffins", "buns", "tortillas", "cake"]],
  ["Meat & Seafood", ["beef", "steak", "chicken", "pork", "bacon", "sausage", "turkey", "ham", "cod", "salmon", "shrimp", "fish", "tuna", "lamb"]],
  ["Dairy & Eggs", ["butter", "cheese", "yogurt", "eggs", "egg", "cream"]],
  ["Fruits", ["apple", "apples", "banana", "bananas", "berries", "blueberry", "blueberries", "strawberry", "strawberries", "raspberry", "raspberries", "blackberry", "blackberries", "grape", "grapes", "lemon", "lemons", "lime", "limes", "orange", "oranges", "mango", "mangoes", "pineapple", "peach", "peaches", "pear", "pears", "plum", "plums", "kiwi", "watermelon", "melon", "cantaloupe", "cherry", "cherries", "grapefruit"]],
  ["Vegetables", ["spinach", "greens", "lettuce", "broccoli", "corn", "cucumber", "cucumbers", "carrot", "carrots", "tomato", "tomatoes", "onion", "onions", "potato", "potatoes", "peas", "avocado", "avocados", "pepper", "peppers", "celery", "cabbage", "cauliflower", "zucchini", "squash", "eggplant", "asparagus", "kale", "mushroom", "mushrooms", "garlic", "beet", "beets", "radish", "radishes", "green beans", "ginger"]],
];

export function kitchenCategory(name: string, override?: string | null): KitchenCategory {
  if (isKitchenCategory(override)) return override;
  const text = ` ${kitchenItemKey(name).replace(/[^a-z0-9%]+/g, " ")} `;
  for (const [category, words] of RULES) if (words.some((w) => text.includes(` ${w} `))) return category;
  return "Other";
}

const RECEIPT_NOISE = /^(sub ?total|total|estimated total|order total|grand total|sales tax|tax(es)?|delivery( fee)?|service fee|bag fee|driver tip|tip|savings|you saved|discount|coupon|promo|payment|visa|mastercard|amex|debit|credit|change|balance|order( #| number)?|item(s)? (count|total)|qty|quantity|price|thank you)\b/i;
const PRICE = /[-−]?\s*(?:US)?\$\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:\/|per)\s*(?:lb|lbs|oz|kg|g|ea|each|ct))?|\b\d[\d,]*\.\d{2}\b(?:\s*(?:USD|ea|each))?/gi;

/** Cleans a pasted grocery order: strips prices and receipt lines, reads quantities, and combines duplicates. */
export function parseGroceryOrder(text: string): { name: string; quantity: number }[] {
  const totals = new Map<string, { name: string; quantity: number }>();
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/\t+/g, " ").trim();
    if (!line) continue;
    let quantity = 1;
    const read = (n: string) => { const q = Number.parseInt(n, 10); if (q > 0 && q < 100) quantity = q; return " "; };
    line = line
      .replace(/\(?\b(?:qty|quantity)\s*:?\s*(\d+)\)?/i, (_m, n: string) => read(n))
      .replace(/^(\d+)\s*[x×]\s+/i, (_m, n: string) => read(n))
      .replace(/\s+[x×]\s*(\d+)$/i, (_m, n: string) => read(n));
    line = line.replace(/@\s*/g, " ").replace(PRICE, " ").replace(/\(\s*\)/g, " ");
    line = line.replace(/^[\s\-–—•*|·:,.]+|[\s\-–—•*|·:,.]+$/g, "").replace(/\s+/g, " ").trim();
    if (!/[a-z]/i.test(line) || RECEIPT_NOISE.test(line) || line.length > 200) continue;
    line = cleanItemName(line);
    const key = kitchenItemKey(line);
    const existing = totals.get(key);
    if (existing) existing.quantity += quantity; else totals.set(key, { name: line, quantity });
  }
  return [...totals.values()];
}
