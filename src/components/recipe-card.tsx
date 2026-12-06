import { Clock, Heart, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Idea } from "@/lib/meals";
import { HighlightButton } from "@/components/recipe-highlights";

export function RecipeCard({ recipe, favorite = false, disabled = false, onToggle, priorityItems = [] }: {
  recipe: Idea;
  favorite?: boolean;
  disabled?: boolean;
  onToggle?: () => void;
  priorityItems?: readonly string[];
}) {
  return (
    <article className={`min-w-0 rounded-lg border p-6 shadow-sm ${priorityItems.length ? "border-accent-foreground/40 bg-accent/30 ring-1 ring-accent-foreground/25" : "bg-card"}`}>
      {priorityItems.length > 0 && (
        <div className="mb-3 text-sm text-accent-foreground">
          <span className="inline-flex items-center gap-1.5 font-semibold"><Star className="size-4 fill-current" aria-hidden="true" /> Uses priority items</span>
          <p className="mt-1 break-words text-xs">{priorityItems.join(", ")}</p>
        </div>
      )}
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-medium text-secondary-foreground">{recipe.mealType}</span>
          {recipe.timeMinutes > 0 && <span className="inline-flex items-center gap-1"><Clock className="size-3.5" /> {recipe.timeMinutes} min</span>}
        </div>
        {onToggle && <Button type="button" variant="ghost" size="icon" className={`shrink-0 ${favorite ? "text-primary" : "text-muted-foreground"}`} aria-label={`${favorite ? "Unfavorite" : "Favorite"} ${recipe.name}`} title={favorite ? "Remove from favorites" : "Save to favorites"} aria-pressed={favorite} disabled={disabled} onClick={onToggle}>
          <Heart className={favorite ? "fill-current" : ""} />
        </Button>}
      </div>
      <h3 className="break-words font-display text-2xl text-card-foreground">{recipe.name}</h3>
      <p className="mt-1 break-words text-muted-foreground">{recipe.description}</p>
      <div className="mt-3"><HighlightButton recipe={recipe} /></div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {recipe.usesFromOrder.map((x, i) => <span key={i} className="break-words rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">{x}</span>)}
        {recipe.extrasNeeded.map((x, i) => <span key={i} className="inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5 text-xs text-muted-foreground"><Plus className="size-3 shrink-0" />{x}</span>)}
      </div>
      <ol className="mt-4 list-decimal space-y-1 break-words pl-5 text-sm text-card-foreground">
        {recipe.steps.map((step, i) => <li key={i}>{step}</li>)}
      </ol>
    </article>
  );
}