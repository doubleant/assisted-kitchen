import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format, parseISO } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RecipeCard } from "@/components/recipe-card";
import { supabase } from "@/integrations/supabase/client";
import { mealSlots, plannedMealSchema, plannerWeek, type PlannedMealInput } from "@/lib/meal-planning";
import { useRecipeHighlights } from "@/components/recipe-highlights";
import type { Idea } from "@/lib/meals";

export function MealPlanner({ userId, kitchen }: { userId: string; kitchen: { name: string; quantity: number }[] }) {
  const qc = useQueryClient();
  const highlights = useRecipeHighlights();
  const [weekDate, setWeekDate] = useState("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<PlannedMealInput["meal_slot"]>("Dinner");
  const [selection, setSelection] = useState<{ id?: string; recipe: Idea } | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const today = format(new Date(), "yyyy-MM-dd");
    setWeekDate(today);
    setDate(today);
  }, []);
  const dates = weekDate ? plannerWeek(weekDate) : [];
  const firstDate = dates[0] ?? "";
  const lastDate = dates[6] ?? "";
  const plans = useQuery({
    queryKey: ["planned-meals", userId, firstDate, lastDate],
    enabled: Boolean(firstDate),
    queryFn: async () => {
      const { data, error } = await supabase.from("planned_meals").select("id,planned_date,meal_slot,recipe,comment").eq("user_id", userId).gte("planned_date", firstDate).lte("planned_date", lastDate).order("created_at");
      if (error) throw error;
      return data.flatMap((row) => {
        const parsed = plannedMealSchema.safeParse(row);
        return parsed.success ? [{ id: row.id, ...parsed.data }] : [];
      });
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!selection) throw new Error("Choose a recipe first.");
      const value = plannedMealSchema.parse({ planned_date: date, meal_slot: slot, recipe: selection.recipe, comment });
      const result = selection.id
        ? await supabase.from("planned_meals").update(value).eq("id", selection.id).eq("user_id", userId).select("id").single()
        : await supabase.from("planned_meals").insert({ ...value, user_id: userId }).select("id").single();
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      setWeekDate(date); setSelection(null); setComment(""); setError(null);
      await qc.invalidateQueries({ queryKey: ["planned-meals", userId] });
    },
    onError: () => setError("Couldn't save your meal. Check the date and try again."),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("planned_meals").delete().eq("id", id).eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: async () => { setSelection(null); setError(null); await qc.invalidateQueries({ queryKey: ["planned-meals", userId] }); },
    onError: () => setError("Couldn't remove your planned meal. Please try again."),
  });
  const choose = (recipe: Idea) => { setSelection({ recipe }); setComment(""); setError(null); };
  const busy = save.isPending || remove.isPending;
  return <section aria-label="Meal planner" className="space-y-6">
    <h2 className="flex items-center gap-2 font-display text-xl text-foreground"><CalendarDays className="size-5" /> Meal Plan</h2>
    {error && !selection && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <section aria-label="Highlights" className="space-y-3">
      <h3 className="font-display text-xl text-foreground">Highlights</h3>
      <p className="text-sm text-muted-foreground">Recipes you want to cook today.</p>
      {highlights.isPending ? <p className="text-sm text-muted-foreground">Loading Highlights…</p> : highlights.isError ? <p role="alert" className="text-sm text-destructive">Couldn't load Highlights.</p> : highlights.data?.length ? <ul className="grid gap-3">{highlights.data.map(({ id, recipe }) => <li key={id} className="space-y-2"><RecipeCard recipe={recipe} /><Button variant="outline" size="sm" onClick={() => choose(recipe)}><CalendarDays className="size-4" /> Add to Meal Plan</Button></li>)}</ul> : <p className="text-sm text-muted-foreground">No highlighted recipes yet.</p>}
    </section>
    <h3 className="font-semibold text-foreground">Weekly Meal Plan</h3>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous week" title="Previous week" disabled={!weekDate} onClick={() => setWeekDate(format(addDays(parseISO(weekDate), -7), "yyyy-MM-dd"))}><ChevronLeft className="size-4" /></Button>
        <span className="min-w-0 text-sm font-medium text-foreground">{firstDate && `${format(parseISO(firstDate), "MMM d")} – ${format(parseISO(lastDate), "MMM d, yyyy")}`}</span>
        <Button variant="outline" size="icon" aria-label="Next week" title="Next week" disabled={!weekDate} onClick={() => setWeekDate(format(addDays(parseISO(weekDate), 7), "yyyy-MM-dd"))}><ChevronRight className="size-4" /></Button>
      </div>
      <Button variant="ghost" size="sm" onClick={() => setWeekDate(format(new Date(), "yyyy-MM-dd"))}>This week</Button>
    </div>
    {plans.isError ? <p role="alert" className="text-sm text-destructive">Couldn't load your meal plan. <Button variant="link" onClick={() => plans.refetch()}>Try again</Button></p> : plans.isPending ? <p className="text-sm text-muted-foreground">Loading your meal plan…</p> : <div className="divide-y border-y">
      {dates.map((day) => {
        const entries = (plans.data ?? []).filter((meal) => meal.planned_date === day).sort((a, b) => mealSlots.indexOf(a.meal_slot) - mealSlots.indexOf(b.meal_slot));
        return <div key={day} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
          <p className="text-sm font-semibold text-foreground">{format(parseISO(day), "EEE, MMM d")}</p>
          {entries.length ? <ul className="grid min-w-0 gap-2">{entries.map((entry) => <li key={entry.id} className="min-w-0"><Button variant="ghost" className="h-auto w-full justify-start whitespace-normal px-2 py-2 text-left" onClick={() => { setDate(entry.planned_date); setSlot(entry.meal_slot); setComment(entry.comment); setSelection({ id: entry.id, recipe: entry.recipe }); setError(null); }}><span className="w-16 shrink-0 text-xs text-muted-foreground">{entry.meal_slot}</span><span className="min-w-0 break-words">{entry.recipe.name}{entry.comment && <span className="mt-1 block text-xs font-normal text-muted-foreground">{entry.comment}</span>}</span></Button></li>)}</ul> : <span className="px-2 text-sm text-muted-foreground">No meals planned</span>}
        </div>;
      })}
    </div>}

      <Dialog open={Boolean(selection)} onOpenChange={(open) => { if (!open && !busy) { setSelection(null); setComment(""); setError(null); } }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{selection?.id ? "Planned meal" : "Plan a recipe"}</DialogTitle><DialogDescription>Planning leaves your kitchen quantities unchanged.</DialogDescription></DialogHeader>
        {selection && <>
          <RecipeCard recipe={selection.recipe} />
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0"><label htmlFor="planned-date" className="mb-2 block text-sm font-medium text-foreground">Cooking date</label><Input id="planned-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></div>
              <div><label id="meal-slot-label" className="mb-2 block text-sm font-medium text-foreground">Meal</label><Select value={slot} onValueChange={(value) => { const parsed = plannedMealSchema.shape.meal_slot.safeParse(value); if (parsed.success) setSlot(parsed.data); }}><SelectTrigger aria-labelledby="meal-slot-label"><SelectValue /></SelectTrigger><SelectContent>{mealSlots.map((meal) => <SelectItem key={meal} value={meal}>{meal}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="min-w-0"><label htmlFor="planned-comment" className="mb-2 block text-sm font-medium text-foreground">Comment</label><Textarea id="planned-comment" value={comment} maxLength={500} onChange={(event) => setComment(event.target.value)} placeholder="e.g. double the garlic, serve with a side salad" /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-between gap-2">
              <Button type="submit" disabled={busy || !date}><CalendarDays className="size-4" />{save.isPending ? "Saving…" : selection.id ? "Save changes" : "Add to meal plan"}</Button>
              {selection.id && <Button type="button" variant="outline" disabled={busy} onClick={() => { if (selection.id) remove.mutate(selection.id); }}><Trash2 className="size-4" />Remove meal</Button>}
            </div>
          </form>
        </>}
      </DialogContent>
    </Dialog>
  </section>;
}