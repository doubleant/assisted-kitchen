import { ShoppingRecommendations } from "@/components/shopping-recommendations";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ExternalLink, Heart, Plus, RefreshCw, Sparkles, Store, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPremiumOverview, generateShoppingAdvice, type PremiumOverview } from "@/lib/premium-tools.functions";
import { type ShoppingAdvice } from "@/lib/premium-insights";
import { cleanItemName, kitchenItemKey } from "@/lib/kitchen";
import { supabase } from "@/integrations/supabase/client";
import { useCookingProfile } from "@/hooks/use-cooking-profile";
import { premiumToolsPolicy } from "@/lib/premium";
import { MealPlanner } from "@/components/meal-planner";
import { SavedRecipeMatches } from "@/components/saved-recipe-matches";

const FLAVOR_SHOWN = 4;

export function PremiumWorkspace({ userId, onEditProfile }: { userId: string; onEditProfile: () => void }) {
  const fetchOverview = useServerFn(getPremiumOverview);
  const overview = useQuery({ queryKey: ["premium-tools", userId], queryFn: () => fetchOverview(), staleTime: 0 });
  return overview.isPending ? <p className="text-sm text-muted-foreground">Loading your kitchen tools…</p> : overview.isError ? <div role="alert" className="text-sm text-destructive">Couldn't load your kitchen tools. <Button variant="link" onClick={() => overview.refetch()}>Try again</Button></div> : <PremiumTools userId={userId} data={overview.data} onEditProfile={onEditProfile} />;
}

function PremiumTools({ userId, data, onEditProfile }: { userId: string; data: PremiumOverview; onEditProfile: () => void }) {
  const qc = useQueryClient();
  const profile = useCookingProfile(userId);
  const [newItem, setNewItem] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generate = useServerFn(generateShoppingAdvice);
  const refresh = async () => { await qc.invalidateQueries({ queryKey: ["premium-tools", userId] }); };
  const advice = useMutation({
    mutationFn: async () => { const result = await generate(); if (result.error) throw new Error(result.error); },
    onSuccess: async () => { setError(null); await refresh(); },
    onError: (error) => setError(error.message || "Couldn't generate suggestions."),
  });
  const shopping = useMutation({
    mutationFn: async (action: { type: "add"; name: string; reason: string; source: "restock" | "sauce" | "goals" | "manual" } | { type: "remove" | "purchase"; id: string }) => {
      if (action.type === "add") {
        const { error } = await supabase.rpc("add_shopping_item", { item_name: cleanItemName(action.name), item_reason: action.reason, item_source: action.source });
        if (error) throw error;
      } else if (action.type === "purchase") {
        const { error } = await supabase.rpc("purchase_shopping_item", { shopping_id: action.id });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("shopping_items").delete().eq("id", action.id);
        if (error) throw error;
      }
    },
    onSuccess: async () => { setError(null); setNewItem(""); await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ["kitchen", userId] })]); },
    onError: () => setError("Couldn't update your shopping list. Please try again."),
  });
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const hide = (name: string) => setHidden((prev) => new Set(prev).add(kitchenItemKey(cleanItemName(name))));
  const onList = (name: string) => hidden.has(kitchenItemKey(cleanItemName(name))) || data.shopping.some((item) => item.item_key === kitchenItemKey(cleanItemName(name)));
  const addButton = (name: string, reason: string, source: "restock" | "sauce" | "goals") => <Button size="sm" variant="outline" className="mt-3" disabled={onList(name)} onClick={() => { hide(name); shopping.mutate({ type: "add", name, reason, source }); }}>{onList(name) ? <Check className="size-4" /> : <Plus className="size-4" />}{onList(name) ? "On grocery list" : "Add to grocery list"}</Button>;
  const declines = useQuery({ queryKey: ["restock-declines", userId], queryFn: async () => {
    const { data: rows, error: err } = await supabase.from("restock_declines").select("name,item_key").eq("user_id", userId).order("created_at", { ascending: false });
    if (err) throw err; return rows;
  } });
  const dismissFlavor = useMutation({ mutationFn: async (name: string) => {
    const { error: err } = await supabase.from("restock_declines").insert({ user_id: userId, name: cleanItemName(name) });
    if (err) throw err;
  }, onSuccess: async () => { setError(null); await qc.invalidateQueries({ queryKey: ["restock-declines", userId] }); }, onError: () => setError("Couldn't remove that suggestion. Please try again.") });
  const flavorFavorites = useQuery({ queryKey: ["recipe-favorites", userId, "flavor"], queryFn: async () => {
    const { data: rows, error: err } = await supabase.from("recipe_favorites").select("id,recipe_key").eq("kind", "flavor");
    if (err) throw err; return rows;
  } });
  const flavorKey = (name: string) => JSON.stringify(["flavor", kitchenItemKey(cleanItemName(name))]);
  const toggleFlavorFavorite = useMutation({ mutationFn: async (item: ShoppingAdvice["sauces"][number]) => {
    const existing = flavorFavorites.data?.find((f) => f.recipe_key === flavorKey(item.name));
    if (existing) { const { error: err } = await supabase.from("recipe_favorites").delete().eq("id", existing.id); if (err) throw err; }
    else { const { error: err } = await supabase.from("recipe_favorites").insert({ recipe_key: flavorKey(item.name), kind: "flavor", recipe: { name: item.name, reason: item.reason, recipeIdeas: item.recipeIdeas } }); if (err && err.code !== "23505") throw err; }
  }, onSuccess: async () => { setError(null); await qc.invalidateQueries({ queryKey: ["recipe-favorites", userId] }); }, onError: () => setError("Couldn't update your favorites. Please try again.") });
  const declinedKeys = new Set((declines.data ?? []).map((d) => kitchenItemKey(d.name)));
  const allSauces = (data.advice?.sauces ?? []).filter((item) => !declinedKeys.has(kitchenItemKey(cleanItemName(item.name))) && !onList(item.name));
  const visibleSauces = allSauces.slice(0, FLAVOR_SHOWN);
  const allFoods = (data.advice?.foods ?? []).filter((item) => !declinedKeys.has(kitchenItemKey(cleanItemName(item.name))) && !onList(item.name));
  const visibleFoods = allFoods.slice(0, FLAVOR_SHOWN);
  const suggestions = (items: ShoppingAdvice["foods"], source: "sauce" | "goals") => items.length ? <ul className="divide-y">
    {items.map((item, index) => <li key={`${item.name}-${index}`} className={`relative py-4 first:pt-0 ${source === "sauce" ? "pr-20" : "pr-10"}`}>
      {source === "sauce" && (() => { const fav = flavorFavorites.data?.some((f) => f.recipe_key === flavorKey(item.name)) ?? false; return <Button variant="ghost" size="icon" className={`absolute right-9 top-2 ${fav ? "text-primary" : "text-muted-foreground"}`} aria-label={`${fav ? "Unfavorite" : "Favorite"} ${item.name}`} aria-pressed={fav} disabled={toggleFlavorFavorite.isPending || !flavorFavorites.isSuccess} onClick={() => toggleFlavorFavorite.mutate(item)}><Heart className={`size-4 ${fav ? "fill-current" : ""}`} /></Button>; })()}
      {<Button variant="ghost" size="icon" className="absolute right-0 top-2" aria-label={`Dismiss ${item.name}`} onClick={() => { hide(item.name); dismissFlavor.mutate(item.name); }}><X className="size-4" /></Button>}
      <h3 className="font-semibold text-foreground">{item.name}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{item.reason}</p>
      {!!item.recipeIdeas.length && <ul className="mt-2 space-y-3 text-sm text-foreground">{item.recipeIdeas.map((recipe, i) => <li key={i}>{recipe}</li>)}</ul>}
      {addButton(item.name, item.reason, source)}
    </li>)}
  </ul> : <p className="text-sm text-muted-foreground">{data.advice ? "No suggestions remain here. Use the button above when you want new ideas." : "No suggestions yet. Use the button above to request ideas."}</p>;
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{premiumToolsPolicy.requiresSubscription ? "Subscription tools" : "Free kitchen tools"}</span>
      <Button variant="ghost" size="sm" onClick={refresh}><RefreshCw className="size-4" /> Refresh</Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Tabs defaultValue="shopping" className="min-w-0">
      <div className="grid min-w-0 gap-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6">
        <TabsList aria-label="Kitchen tools sections" className="grid h-auto w-full grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-muted-foreground sm:sticky sm:top-6 sm:h-fit sm:w-auto sm:grid-cols-1 sm:gap-1.5">
          <TabsTrigger value="cook-saved" className="h-auto justify-start whitespace-normal text-left">My Favorite Recipes</TabsTrigger><TabsTrigger value="meal-plan" className="justify-start text-left">Meal Plan</TabsTrigger><TabsTrigger value="flavor" className="h-auto justify-start whitespace-normal text-left">Add More Flavor</TabsTrigger><TabsTrigger value="goals" className="justify-start text-left">Goal Getters</TabsTrigger><TabsTrigger value="shopping" className="justify-start text-left">Grocery List ({data.shopping.length})</TabsTrigger><TabsTrigger value="store" className="justify-start text-left">Find In Stores</TabsTrigger>
        </TabsList>
        <div className="min-w-0">
      <TabsContent value="meal-plan"><MealPlanner userId={userId} kitchen={data.kitchen} /></TabsContent>
      <TabsContent value="cook-saved" className="space-y-4">
        <h2 className="font-display text-xl text-foreground">My Favorite Recipes</h2>
        <p className="text-sm text-muted-foreground">All the recipes you’ve favorited and uploaded, with a match percentage showing how closely their ingredients match the items already in your kitchen.</p>
        <SavedRecipeMatches userId={userId} kitchen={data.kitchen} shopping={data.shopping} addButton={addButton} />
      </TabsContent>
      <TabsContent value="flavor" className="space-y-4">
        <h2 className="font-display text-xl text-foreground">Add More Flavor</h2>
        <Button disabled={advice.isPending} onClick={() => advice.mutate()}><Sparkles className="size-4" /> {advice.isPending ? "Finding possibilities…" : "Find new food & flavor ideas"}</Button>
        {data.adviceDate && <p className="text-xs text-muted-foreground">Suggested {new Date(data.adviceDate).toLocaleDateString()}</p>}
        {suggestions(visibleSauces, "sauce")}
        {advice.isPending && !!data.advice && <p className="text-xs text-muted-foreground">Finding more suggestions…</p>}
      </TabsContent>
      <TabsContent value="goals" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl text-foreground">Goal Getters</h2><Button variant="outline" size="sm" onClick={onEditProfile}>About Me</Button></div>
        <p className="text-sm text-muted-foreground">Foods to add to your list that complement your meal plans, expand your favorite dishes, and help you meet your cooking, health and dietary goals.</p>
        {profile.isError ? <p role="alert" className="text-sm text-destructive">Couldn't load your goals. <Button variant="link" onClick={() => profile.refetch()}>Try again</Button></p> : <dl className="space-y-2 text-sm"><div><dt className="font-medium text-foreground">Health & dietary goals</dt><dd className="text-muted-foreground">{profile.data?.preferences.healthGoals || "Not set"}</dd></div><div><dt className="font-medium text-foreground">Cooking goals</dt><dd className="text-muted-foreground">{profile.data?.preferences.goals || "Not set"}</dd></div></dl>}
        <Button disabled={advice.isPending} onClick={() => advice.mutate()}><Sparkles className="size-4" /> {advice.isPending ? "Reviewing your groceries…" : "Review orders & suggest foods"}</Button>
        {data.advice && <p className="text-sm text-foreground">{data.advice.orderReview}</p>}
        <p className="text-xs text-muted-foreground">Grocery orders aren't a complete picture of what you eat. These are food ideas, not medical advice. Check labels and cross-contact risks for allergies.</p>
        {suggestions(visibleFoods, "goals")}
        {advice.isPending && !!data.advice && <p className="text-xs text-muted-foreground">Finding more suggestions…</p>}
      </TabsContent>
      <TabsContent value="shopping" className="space-y-4">
        <h2 className="font-display text-xl text-foreground">Grocery List</h2>
        <p className="text-xs text-muted-foreground">Saved in this app. No items have been sent to a grocery-store cart.</p>
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (newItem.trim()) shopping.mutate({ type: "add", name: newItem.trim(), reason: "", source: "manual" }); }}><Input aria-label="Shopping item" value={newItem} maxLength={200} onChange={(event) => setNewItem(event.target.value)} placeholder="Add a shopping item" className="min-w-0" /><Button type="submit" size="icon" aria-label="Add shopping item" disabled={!newItem.trim() || shopping.isPending}><Plus className="size-4" /></Button></form>
        {data.shopping.length ? <ul className="divide-y">{data.shopping.map((item) => <li key={item.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words text-sm font-medium text-foreground">{item.name} · {item.quantity}</p>{item.reason && <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>}</div><div className="flex shrink-0 gap-1"><Button variant="outline" size="icon" title="Bought — move to kitchen" aria-label={`Bought ${item.name}, move to kitchen`} disabled={shopping.isPending} onClick={() => shopping.mutate({ type: "purchase", id: item.id })}><Check className="size-4" /></Button><Button variant="ghost" size="icon" title="Remove from shopping list" aria-label={`Remove ${item.name} from shopping list`} disabled={shopping.isPending} onClick={() => shopping.mutate({ type: "remove", id: item.id })}><Trash2 className="size-4" /></Button></div></li>)}</ul> : <p className="text-sm text-muted-foreground">Your shopping list is empty.</p>}
        <ShoppingRecommendations userId={userId} usage={data.usage} kitchen={data.kitchen} shopping={data.shopping} addButton={addButton} />
      </TabsContent>
      <TabsContent value="store" className="space-y-4">
        <h2 className="flex items-center gap-2 font-display text-xl text-foreground"><Store className="size-5" /> Find In Stores</h2>
        <p className="text-sm font-medium text-foreground">Jewel-Osco</p>
        <p className="text-sm text-muted-foreground">Direct account connection and automatic cart transfer are not available here yet. Your list stays in this app; select products and add them in Jewel-Osco.</p>
        <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><a href="https://www.jewelosco.com/" target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> Open Jewel-Osco</a></Button><Button variant="outline" disabled={!data.shopping.length} onClick={async () => { try { await navigator.clipboard.writeText(data.shopping.map((item) => `${item.quantity} × ${item.name}`).join("\n")); setError(null); setCopied(true); } catch { setError("Couldn't copy the list. Please select and copy the items below."); } }}><Copy className="size-4" /> {copied ? "List copied" : "Copy shopping list"}</Button></div>
        <ul className="divide-y">{data.shopping.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0 break-words text-sm text-foreground">{item.quantity} × {item.name}</span><Button asChild variant="ghost" size="sm"><a href={`https://www.jewelosco.com/shop/search-results.html?q=${encodeURIComponent(item.name)}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> Find item</a></Button></li>)}</ul>
      </TabsContent>
        </div>
      </div>
    </Tabs>
  </div>;
}
