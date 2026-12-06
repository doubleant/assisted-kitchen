import { z } from "zod";
import { cookingProfileSchema } from "./cooking-profile";

export const mealRequestSchema = z.object({
  order: z
    .string()
    .trim()
    .min(3, "Add some kitchen ingredients before requesting ideas.")
    .max(
      5000,
      "Your kitchen list is too long for one request. Reduce it to 5,000 characters or fewer.",
    ),
  notes: z.string().max(500, "Keep your notes to 500 characters or fewer."),
  priorityItems: z
    .array(z.string().trim().min(1).max(200))
    .max(50, "Select no more than 50 priority ingredients at a time.")
    .refine(
      (items) => items.reduce((length, item) => length + item.length, 0) <= 5000,
      "The selected ingredient names are too long for one request.",
    )
    .default([]),
  cookingProfile: cookingProfileSchema.default(() => cookingProfileSchema.parse({})),
});

const ideaSchema = z.object({
  name: z.string(),
  mealType: z.string(),
  timeMinutes: z.number(),
  description: z.string(),
  usesFromOrder: z.array(z.string()),
  extrasNeeded: z.array(z.string()),
  steps: z.array(z.string()),
});
export const mealPlanSchema = z.object({
  summary: z.string(),
  meals: z.array(ideaSchema),
  drinks: z.array(ideaSchema),
});
export type Idea = z.infer<typeof ideaSchema>;
export type MealPlan = z.infer<typeof mealPlanSchema>;

const ideaJson = (typeDesc: string) => ({
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: [
      "name",
      "mealType",
      "timeMinutes",
      "description",
      "usesFromOrder",
      "extrasNeeded",
      "steps",
    ],
    properties: {
      name: { type: "string" },
      mealType: { type: "string", description: typeDesc },
      timeMinutes: { type: "number" },
      description: { type: "string" },
      usesFromOrder: { type: "array", items: { type: "string" } },
      extrasNeeded: {
        type: "array",
        items: { type: "string" },
        description: "Pantry staples or items not in the kitchen",
      },
      steps: { type: "array", items: { type: "string" } },
    },
  },
});

export const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "meals", "drinks"],
  properties: {
    summary: { type: "string" },
    meals: ideaJson("Breakfast, Lunch, Dinner or Snack"),
    drinks: ideaJson("Smoothie, Juice, Lemonade, Tea, Coffee, Mocktail, Shake or similar"),
  },
} as const;
