import { mealPlanSchema, type Idea } from "./meals";

export type RecipeKind = "meal" | "drink";

export function recipeKey(recipe: Idea, kind: RecipeKind): string {
  return JSON.stringify([kind, recipe.name, recipe.mealType, recipe.timeMinutes, recipe.description, recipe.usesFromOrder, recipe.extrasNeeded, recipe.steps]);
}

export function savedRecipe(value: unknown): Idea | null {
  const parsed = mealPlanSchema.shape.meals.element.safeParse(value);
  return parsed.success ? parsed.data : null;
}
const SECTION = /^\s*(ingredients?|instructions?|directions?|steps?|method|preparation)\s*:?\s*$/i;

/** Turns pasted or uploaded recipe text into a saved-recipe snapshot. The first line is the name; lines under an "Ingredients" heading are ingredients and lines under "Instructions"/"Directions"/"Steps" are steps. Without headings, every remaining line is an ingredient. */
export function parseUploadedRecipe(text: string, fallbackName = ""): Idea | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let name = fallbackName.trim();
  if (!name && lines.length && !SECTION.test(lines[0]!)) name = lines.shift()!;
  const ingredients: string[] = [];
  const steps: string[] = [];
  let section: "ingredients" | "steps" = "ingredients";
  for (const line of lines) {
    const head = line.match(SECTION);
    if (head) { section = /^ingredient/i.test(head[1] ?? "") ? "ingredients" : "steps"; continue; }
    const clean = line.replace(section === "steps" ? /^(step\s*)?\d+[.):]\s*|^[-*•]\s*/i : /^[-*•▢□]\s*|^\d+[.)]\s+(?=\D)/, "").trim();
    if (clean) (section === "steps" ? steps : ingredients).push(clean.slice(0, 200));
  }
  if (!name || !ingredients.length) return null;
  return { name: name.slice(0, 120), mealType: "Uploaded", timeMinutes: 0, description: "", usesFromOrder: ingredients.slice(0, 60), extrasNeeded: [], steps: steps.slice(0, 60) };
}
