import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Upload, X } from "lucide-react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { mealSlots, plannedMealSchema, type PlannedMealInput } from "@/lib/meal-planning";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { parseUploadedRecipe, recipeKey, savedRecipe } from "@/lib/favorites";
import { matchRecipe } from "@/lib/saved-recipe-match";
import type { Idea } from "@/lib/meals";
import { recipeCategories, recipeCategory } from "@/lib/recipe-organization";
import { HighlightButton } from "@/components/recipe-highlights";

type Props = { userId: string; kitchen: { name: string }[]; shopping: { name: string }[]; addButton: (name: string, reason: string, source: "restock" | "sauce" | "goals") => ReactNode };

export function SavedRecipeMatches({ userId, kitchen, shopping }: Props) {
  const qc = useQueryClient();
  const [planning, setPlanning] = useState<Idea | null>(null);
  const favorites = useQuery({
    queryKey: ["favorites", userId, "cook-match"],
    queryFn: async () => {
      const { data, error } = await supabase.from("recipe_favorites").select("id,kind,recipe,is_uploaded").in("kind", ["meal", "drink"]).order("created_at", { ascending: false });
      if (error) throw error;
      return data.flatMap((f) => { const r = savedRecipe(f.recipe); return r ? [{ id: f.id, kind: f.kind, recipe: r, isUploaded: f.is_uploaded }] : []; });
    },
  });
  const results = useMemo(() => {
    const available = kitchen.map((k) => k.name);
    return (favorites.data ?? []).map((f) => ({ ...f, match: matchRecipe(f.recipe, available) })).sort((a, b) => b.match.percent - a.match.percent);
  }, [favorites.data, kitchen]);
  const remove = useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.from("recipe_favorites").delete().eq("id", id).eq("user_id", userId).eq("is_uploaded", true);
    if (error) throw error;
  }, onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: ["favorites", userId] }), qc.invalidateQueries({ queryKey: ["recipe-favorites", userId] })]); } });
  const upload = <UploadRecipe userId={userId} />;
  if (favorites.isPending) return <div className="space-y-6">{upload}<p className="text-sm text-muted-foreground">Checking your saved recipes…</p></div>;
  if (favorites.isError) return <div className="space-y-6">{upload}<p role="alert" className="text-sm text-destructive">Couldn't load your favorites.</p></div>;
  if (!results.length) return <div className="space-y-6">{upload}<p className="text-sm text-muted-foreground">No saved recipes yet. Upload one above or tap the heart on a recipe to save it.</p></div>;
  const card = (r: (typeof results)[number]) => <RecipeMatchCard key={r.id} recipe={r.recipe} match={r.match} onPlan={() => setPlanning(r.recipe)} removeButton={r.isUploaded ? <Button variant="ghost" size="icon" aria-label={`Remove uploaded recipe ${r.recipe.name}`} disabled={remove.isPending} onClick={() => remove.mutate(r.id)}><X className="size-4" /></Button> : null} />;
  return <div className="space-y-6">
    {upload}
    {remove.isError && <p role="alert" className="text-sm text-destructive">Couldn't remove your uploaded recipe. Please try again.</p>}
    {recipeCategories.map((category) => { const items = results.filter((r) => recipeCategory(r.recipe, r.kind) === category); return items.length ? <Group key={category} title={category} empty="">{items.map(card)}</Group> : null; })}
    <PlanDialog userId={userId} recipe={planning} onClose={() => setPlanning(null)} />
  </div>;
}

function Group({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return <section className="space-y-3"><h3 className="font-semibold text-foreground">{title}</h3>{children.length ? <ul className="grid gap-3">{children}</ul> : <p className="text-sm text-muted-foreground">{empty}</p>}</section>;
}

function RecipeMatchCard({ recipe, match, onPlan, removeButton }: { recipe: Idea; match: ReturnType<typeof matchRecipe>; onPlan: () => void; removeButton: ReactNode }) {
  return <li className="relative rounded-lg border bg-card p-4">
    {removeButton && <div className="absolute right-2 top-2">{removeButton}</div>}
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <div className="min-w-0"><p className="font-medium text-card-foreground">{recipe.name}</p><p className="text-xs text-muted-foreground">{recipe.mealType} · {recipe.timeMinutes} min</p></div>
      <span className={`shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-sm font-semibold text-primary ${removeButton ? "mr-9" : ""}`}>{match.percent}% match</span>
    </div>
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${match.percent}%` }} /></div>
    {!!match.have.length && <p className="mt-3 text-sm text-foreground"><span className="font-medium">You have:</span> {match.have.join(", ")}</p>}
    {!!match.missing.length && <div className="mt-2"><p className="text-sm text-foreground"><span className="font-medium">Missing:</span> {match.missing.join(", ")}</p></div>}
    <div className="mt-3 flex flex-wrap gap-2"><HighlightButton recipe={recipe} /><Button variant="outline" size="sm" onClick={onPlan}><CalendarDays className="size-4" /> Add to Meal Plan</Button></div>
  </li>;
}

function UploadRecipe({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const recipe = parseUploadedRecipe(text, name);
      if (!recipe) throw new Error("Add a recipe name and at least one ingredient.");
      const { error } = await supabase.from("recipe_favorites").insert({ recipe_key: recipeKey(recipe, "meal"), kind: "meal", recipe, is_uploaded: true });
      if (error) throw new Error("Couldn't save this recipe. Please try again.");
    },
    onSuccess: () => { setName(""); setText(""); setError(""); setOpen(false); qc.invalidateQueries({ queryKey: ["favorites", userId] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't save this recipe."),
  });
  const readFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 200_000) { setError("That file is too large. Use a text file under 200 KB."); return; }
    setText(await file.text());
    if (!name) setName(file.name.replace(/\.[^.]+$/, ""));
  };
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}><Upload className="mr-2 h-4 w-4" />Upload a recipe</Button>;
  return <form className="space-y-3 rounded-lg border bg-card p-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
    <h3 className="font-semibold text-card-foreground">Upload a recipe</h3>
    <label className="block text-sm font-medium">Recipe name<Input className="mt-1" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Grandma's chili" /></label>
    <label className="block text-sm font-medium">Recipe text
      <Textarea className="mt-1 min-h-40" value={text} maxLength={20000} onChange={(e) => setText(e.target.value)} placeholder={"Ingredients:\n1 lb ground beef\n1 can kidney beans\n\nInstructions:\n1. Brown the beef\n2. Add beans and simmer"} />
    </label>
    <label className="block text-sm font-medium">Or choose a text file<Input className="mt-1" type="file" accept=".txt,.md,text/plain" onChange={(e) => readFile(e.target.files?.[0])} /></label>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex gap-2"><Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save recipe"}</Button><Button type="button" variant="ghost" onClick={() => { setOpen(false); setError(""); }}>Cancel</Button></div>
  </form>;
}

function PlanDialog({ userId, recipe, onClose }: { userId: string; recipe: Idea | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [slot, setSlot] = useState<PlannedMealInput["meal_slot"]>("Dinner");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const value = plannedMealSchema.parse({ planned_date: date, meal_slot: slot, recipe, comment });
      const { error } = await supabase.from("planned_meals").insert({ ...value, user_id: userId });
      if (error) throw error;
    },
    onSuccess: async () => { setComment(""); setError(""); onClose(); await qc.invalidateQueries({ queryKey: ["planned-meals", userId] }); },
    onError: () => setError("Couldn't add this recipe to your meal plan. Check the date and try again."),
  });
  return <Dialog open={Boolean(recipe)} onOpenChange={(open) => { if (!open && !save.isPending) { setError(""); onClose(); } }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Add to meal plan</DialogTitle><DialogDescription>{recipe?.name}</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0"><label htmlFor="cook-plan-date" className="mb-2 block text-sm font-medium text-foreground">Cooking date</label><Input id="cook-plan-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label id="cook-plan-slot" className="mb-2 block text-sm font-medium text-foreground">Meal</label><Select value={slot} onValueChange={(v) => { const p = plannedMealSchema.shape.meal_slot.safeParse(v); if (p.success) setSlot(p.data); }}><SelectTrigger aria-labelledby="cook-plan-slot"><SelectValue /></SelectTrigger><SelectContent>{mealSlots.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <div className="min-w-0"><label htmlFor="cook-plan-comment" className="mb-2 block text-sm font-medium text-foreground">Comment</label><Textarea id="cook-plan-comment" value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={save.isPending || !date}><CalendarDays className="size-4" />{save.isPending ? "Saving…" : "Add to meal plan"}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
