import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Session } from "@supabase/supabase-js";
import { Crown, Heart, UserRound, ShoppingBasket, Sparkles, Plus, LogOut, Refrigerator } from "lucide-react";
import { suggestMeals } from "@/lib/meals.functions";
import { Button } from "@/components/ui/button";
import { cleanItemName, parseGroceryOrder, priorityIngredients, usedPriorityIngredients, type KitchenCategory } from "@/lib/kitchen";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Trash2 } from "lucide-react";
import { KitchenCategoryList } from "@/components/kitchen-category-list";
import { RecipeCard } from "@/components/recipe-card";
import { recipeKey, savedRecipe, type RecipeKind } from "@/lib/favorites";
import { mealRequestSchema, type Idea } from "@/lib/meals";
import { AboutMeDialog } from "@/components/about-me-dialog";
import { useCookingProfile } from "@/hooks/use-cooking-profile";
import { cookingPreferencesForRecipes } from "@/lib/cooking-profile";
import { HighlightButton } from "@/components/recipe-highlights";
import { recipeFromTitle } from "@/lib/recipe-organization";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "What's In My Kitchen — Meal ideas from what you have" },
      { name: "description", content: "Keep track of your grocery orders and kitchen, and get meal ideas from what you have." },
      { property: "og:title", content: "What's In My Kitchen" },
      { property: "og:description", content: "Meal ideas from what's in your kitchen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const input = "w-full rounded-lg border bg-background p-3 text-sm text-foreground outline-hidden focus:ring-3 focus:ring-ring";
const primaryBtn = "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50";
const card = "rounded-2xl border bg-card p-6 shadow-sm";

function Index() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [aboutMeOpen, setAboutMeOpen] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setReady(true); });
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        {session && <nav aria-label="Personal kitchen" className="mb-6 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setAboutMeOpen(true)}><UserRound /> About Me</Button>
          <Button type="button" variant="outline" onClick={() => setHistoryOpen(true)}><Heart /> Favorites</Button>
          <Button asChild><Link to="/premium"><Crown /> Premium</Link></Button>
        </nav>}
        <header className="mb-10 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
          <div className="min-w-0 max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
              <Refrigerator className="size-4" /> What's In My Kitchen
            </p>
            <h1 className="font-display text-4xl leading-tight text-foreground md:text-6xl">Cook from what you already have.</h1>
            <p className="mt-4 text-lg text-muted-foreground">Log your grocery orders, keep your kitchen up to date, and get meal ideas built around it.</p>
          </div>
          {session && (
            <button onClick={() => supabase.auth.signOut()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm text-foreground hover:bg-accent">
              <LogOut className="size-4" /> Sign out
            </button>
          )}
        </header>
        {!ready ? null : session ? <Kitchen key={session.user.id} userId={session.user.id} historyOpen={historyOpen} setHistoryOpen={setHistoryOpen} aboutMeOpen={aboutMeOpen} setAboutMeOpen={setAboutMeOpen} /> : <AuthForm />}
      </div>
    </main>
  );
}

function AuthForm() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg(error.message);
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) setMsg(error.message);
      else if (!data.session) setMsg("Check your email to confirm your account, then sign in.");
    }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className={`${card} mx-auto max-w-md`}>
      <h2 className="font-display text-2xl text-card-foreground">{mode === "in" ? "Sign in to your kitchen" : "Create your kitchen"}</h2>
      <label htmlFor="email" className="mt-5 mb-2 block font-semibold text-card-foreground">Email</label>
      <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      <label htmlFor="password" className="mt-4 mb-2 block font-semibold text-card-foreground">Password</label>
      <input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      {msg && <p className="mt-4 text-sm text-foreground">{msg}</p>}
      <button type="submit" disabled={busy} className={`${primaryBtn} mt-5 w-full`}>{mode === "in" ? "Sign in" : "Sign up"}</button>
      <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }} className="mt-4 w-full text-sm text-primary underline-offset-4 hover:underline">
        {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </form>
  );
}

function Kitchen({ userId, historyOpen, setHistoryOpen, aboutMeOpen, setAboutMeOpen }: { userId: string; historyOpen: boolean; setHistoryOpen: (open: boolean) => void; aboutMeOpen: boolean; setAboutMeOpen: (open: boolean) => void }) {
  const qc = useQueryClient();
  const profile = useCookingProfile(userId);
  const items = useQuery({
    queryKey: ["kitchen", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("kitchen_items").select("id,name,quantity,category_override,is_priority").order("created_at", { ascending: false });
      if (error) throw error; return data;
    },
  });
  const orders = useQuery({
    queryKey: ["orders", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("grocery_orders").select("id,items,created_at").order("created_at", { ascending: false });
      if (error) throw error; return data;
    },
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["kitchen", userId] }); qc.invalidateQueries({ queryKey: ["orders", userId] }); qc.invalidateQueries({ queryKey: ["premium-tools", userId] }); };

  const [orderText, setOrderText] = useState("");
  const [newItem, setNewItem] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const addOrder = useMutation({
    mutationFn: async () => {
      const parsed = parseGroceryOrder(orderText);
      if (!parsed.length) throw new Error("No grocery items found");
      const list = parsed.map((x) => x.quantity > 1 ? `${x.name} (x${x.quantity})` : x.name).slice(0, 200);
      const additions = parsed.flatMap((x) => Array<string>(x.quantity).fill(x.name)).slice(0, 200);
      const o = await supabase.from("grocery_orders").insert({ items: list });
      if (o.error) throw o.error;
      const k = await supabase.rpc("add_kitchen_items", { item_names: additions });
      if (k.error) throw k.error;
    },
    onSuccess: () => { setOrderText(""); setErr(null); refresh(); },
    onError: () => setErr("Couldn't save that order. Please try again."),
  });
  const addItem = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("add_kitchen_items", { item_names: [cleanItemName(newItem)] });
      if (error) throw error;
    },
    onSuccess: () => { setNewItem(""); setErr(null); refresh(); },
    onError: () => setErr("Couldn't add that item."),
  });
  const changeQuantity = useMutation({
    mutationFn: async ({ id, delta }: { id: string; delta: -1 | 1 }) => {
      const { error } = await supabase.rpc("adjust_kitchen_quantity", { item_id: id, delta });
      if (error) throw error;
    },
    onSuccess: async () => { setErr(null); await Promise.all([qc.invalidateQueries({ queryKey: ["kitchen", userId] }), qc.invalidateQueries({ queryKey: ["premium-tools", userId] })]); },
    onError: () => setErr("Couldn't update that quantity. Please try again."),
  });

  const moveItem = useMutation({
    mutationFn: async ({ id, category }: { id: string; category: KitchenCategory }) => {
      const { data, error } = await supabase.from("kitchen_items").update({ category_override: category }).eq("id", id).select("id").single();
      if (error || !data) throw error ?? new Error("Item could not be moved");
    },
    onSuccess: async () => { setErr(null); await qc.invalidateQueries({ queryKey: ["kitchen", userId] }); },
    onError: () => setErr("Couldn't move that item. Please try again."),
  });
  const setPriority = useMutation({
    onMutate: async ({ id, checked }: { id: string; checked: boolean }) => {
      await qc.cancelQueries({ queryKey: ["kitchen", userId] });
      const previous = qc.getQueryData<NonNullable<typeof items.data>>(["kitchen", userId]);
      qc.setQueryData<NonNullable<typeof items.data>>(["kitchen", userId], (current) => current?.map((item) => item.id === id ? { ...item, is_priority: checked } : item));
      return { previous };
    },
    mutationFn: async ({ id, checked }: { id: string; checked: boolean }) => {
      const { data, error } = await supabase.from("kitchen_items").update({ is_priority: checked }).eq("id", id).select("id").single();
      if (error || !data) throw error ?? new Error("Priority could not be saved");
    },
    onSuccess: async () => { setErr(null); await qc.invalidateQueries({ queryKey: ["kitchen", userId] }); },
    onError: (_error, _variables, context) => {
      if (context?.previous) qc.setQueryData(["kitchen", userId], context.previous);
      setErr("Couldn't save that priority. Please try again.");
    },
  });
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const orderLines = (items: string[]) => parseGroceryOrder(items.join("\n")).map((x) => x.quantity > 1 ? `${x.name} (x${x.quantity})` : x.name);
  const openOrder = orders.data?.find((o) => o.id === openOrderId) ?? null;
  const openOrderLines = openOrder ? orderLines(openOrder.items) : [];
  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("grocery_orders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { setErr(null); setOpenOrderId(null); await qc.invalidateQueries({ queryKey: ["orders", userId] }); },
    onError: () => setErr("Couldn't delete that order. Please try again."),
  });

  const suggest = useServerFn(suggestMeals);
  const kitchenList = (items.data ?? []).map((i) => `${i.name} (quantity: ${i.quantity})`).join("\n");
  const priorityItems = priorityIngredients(items.data ?? []);
  const m = useMutation({ mutationFn: async () => {
    const selectedItems = [...priorityItems];
    if (!profile.data) throw new Error("Cooking preferences are not loaded");
    const request = mealRequestSchema.safeParse({ order: kitchenList, notes, priorityItems: selectedItems, cookingProfile: cookingPreferencesForRecipes(profile.data.preferences) });
    if (!request.success) throw new Error(request.error.issues[0]?.message || "Please check your kitchen items and preferences.");
    const result = await suggest({ data: request.data });
    return { ...result, priorityItems: selectedItems };
  } });
  const plan = m.data?.plan;

  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const favorites = useQuery({
    queryKey: ["recipe-favorites", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("recipe_favorites").select("id,recipe_key,kind,recipe,created_at").order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((favorite) => {
        const recipe = savedRecipe(favorite.recipe);
        return recipe && (favorite.kind === "meal" || favorite.kind === "drink")
          ? { ...favorite, recipe_key: recipeKey(recipe, favorite.kind) }
          : favorite;
      });
    },
  });
  const toggleFavorite = useMutation({
    mutationFn: async ({ recipe, kind }: { recipe: Idea; kind: RecipeKind }) => {
      const key = recipeKey(recipe, kind);
      const existing = favorites.data?.find((f) => f.recipe_key === key);
      if (existing) {
        const { error } = await supabase.from("recipe_favorites").delete().eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("recipe_favorites").insert({ recipe_key: key, kind, recipe });
        if (error && error.code !== "23505") throw error;
      }
    },
    onSuccess: async () => {
      setFavoriteError(null);
      await qc.invalidateQueries({ queryKey: ["recipe-favorites", userId] });
    },
    onError: () => setFavoriteError("Couldn't update your favorites. Please try again."),
  });
  const favoriteCard = (recipe: Idea, kind: RecipeKind, selectedItems: readonly string[] = []) => (
    <RecipeCard key={recipeKey(recipe, kind)} recipe={recipe}
      priorityItems={usedPriorityIngredients(recipe.usesFromOrder, selectedItems)}
      favorite={favorites.data?.some((f) => f.recipe_key === recipeKey(recipe, kind)) ?? false}
      disabled={toggleFavorite.isPending || !favorites.isSuccess}
      onToggle={() => toggleFavorite.mutate({ recipe, kind })} />
  );
  const saved = (favorites.data ?? []).flatMap((f) => {
    const recipe = savedRecipe(f.recipe);
    return recipe && (f.kind === "meal" || f.kind === "drink") ? [{ ...f, recipe, kind: f.kind as RecipeKind }] : [];
  });

  const savedFlavors = (favorites.data ?? []).flatMap((f) => {
    if (f.kind !== "flavor" || typeof f.recipe !== "object" || !f.recipe || Array.isArray(f.recipe)) return [];
    const r = f.recipe as { name?: unknown; reason?: unknown; recipeIdeas?: unknown };
    return typeof r.name === "string" ? [{ id: f.id, created_at: f.created_at, name: r.name, reason: typeof r.reason === "string" ? r.reason : "", recipeIdeas: Array.isArray(r.recipeIdeas) ? r.recipeIdeas.filter((x): x is string => typeof x === "string") : [] }] : [];
  });
  const removeFlavor = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("recipe_favorites").delete().eq("id", id); if (error) throw error; },
    onSuccess: async () => { setFavoriteError(null); await qc.invalidateQueries({ queryKey: ["recipe-favorites", userId] }); },
    onError: () => setFavoriteError("Couldn't update your favorites. Please try again."),
  });

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <AboutMeDialog userId={userId} open={aboutMeOpen} onOpenChange={setAboutMeOpen} />
      <div className="grid h-fit gap-6">
        {err && <p className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground">{err}</p>}
        <section className={card}>
          <h2 className="mb-1 flex items-center gap-2 font-semibold text-card-foreground"><Refrigerator className="size-4" /> In My Kitchen</h2>
          <form className="my-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newItem.trim()) addItem.mutate(); }}>
            <input aria-label="New item" maxLength={200} value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add an item, e.g. butter" className={`${input} min-w-0`} />
            <Button type="submit" size="icon" aria-label="Add item" title="Add item" disabled={!newItem.trim() || addItem.isPending} className="h-auto shrink-0"><Plus className="size-4" /></Button>
          </form>
          {items.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : items.isError ? <p className="text-sm text-destructive">Couldn't load your kitchen. Please refresh to try again.</p> : items.data?.length ? (
            <KitchenCategoryList items={items.data} moving={moveItem.isPending} adjusting={changeQuantity.isPending}
              savingPriority={setPriority.isPending} onPriority={(id, checked) => setPriority.mutate({ id, checked })}
              onMove={(id, category) => moveItem.mutateAsync({ id, category })}
              onQuantity={(id, delta) => changeQuantity.mutate({ id, delta })} />
          ) : <p className="text-sm text-muted-foreground">Your kitchen is empty. Add a grocery order below.</p>}
        </section>

        <form className={card} onSubmit={(e) => { e.preventDefault(); if (orderText.trim()) addOrder.mutate(); }}>
          <label htmlFor="order" className="mb-2 flex items-center gap-2 font-semibold text-card-foreground"><ShoppingBasket className="size-4" /> Add a grocery order</label>
          <textarea id="order" rows={6} value={orderText} onChange={(e) => setOrderText(e.target.value)} placeholder="Paste your order — prices are removed and repeat items are combined" className={`${input} resize-y font-mono`} />
          <button type="submit" disabled={!orderText.trim() || addOrder.isPending} className={`${primaryBtn} mt-3 w-full`}>{addOrder.isPending ? "Saving…" : "Save order to kitchen"}</button>
        </form>

        <section className={card}>
          <h2 className="mb-3 font-semibold text-card-foreground">Past grocery orders</h2>
          {orders.data?.length ? (
            <ul className="grid gap-3">
              {orders.data.map((o) => (
                <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border p-3 text-sm">
                  <button type="button" onClick={() => setOpenOrderId(o.id)} className="min-w-0 rounded-md text-left outline-hidden focus-visible:ring-3 focus-visible:ring-ring" aria-label={`Open order from ${new Date(o.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}`}>
                    <p className="truncate font-medium text-card-foreground">{new Date(o.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })} · {orderLines(o.items).length} items</p>
                    <p className="truncate text-muted-foreground">{orderLines(o.items).join(", ")}</p>
                  </button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Delete order" title="Delete order" disabled={deleteOrder.isPending} onClick={() => deleteOrder.mutate(o.id)}><Trash2 className="size-4" /></Button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No orders yet.</p>}
          <Dialog open={!!openOrder} onOpenChange={(v) => { if (!v) setOpenOrderId(null); }}>
            <DialogContent>
              {openOrder && (<>
                <DialogHeader>
                  <DialogTitle>Order from {new Date(openOrder.created_at).toLocaleDateString(undefined, { dateStyle: "long" })}</DialogTitle>
                  <DialogDescription>{openOrderLines.length} items</DialogDescription>
                </DialogHeader>
                <ul className="max-h-80 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-foreground">
                  {openOrderLines.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
                <DialogFooter>
                  <Button type="button" variant="destructive" disabled={deleteOrder.isPending} onClick={() => deleteOrder.mutate(openOrder.id)}><Trash2 className="size-4" /> Delete order</Button>
                </DialogFooter>
              </>)}
            </DialogContent>
          </Dialog>
        </section>
      </div>

      <section aria-live="polite" className="grid h-fit gap-5">
        {!historyOpen && favoriteError && <p role="alert" className="text-sm text-destructive">{favoriteError}</p>}
        {!historyOpen && favorites.isError && <p role="alert" className="text-sm text-destructive">Couldn't load favorites. <Button variant="link" onClick={() => favorites.refetch()}>Try again</Button></p>}
        <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>Favorites</DialogTitle>
              <DialogDescription>Your saved meal and homemade drink recipes.</DialogDescription>
            </DialogHeader>
            {favoriteError && <p role="alert" className="text-sm text-destructive">{favoriteError}</p>}
            {favorites.isLoading ? <p className="text-sm text-muted-foreground">Loading favorites…</p> : favorites.isError ? (
              <div className="text-sm text-destructive">Couldn't load your favorites. <Button variant="link" onClick={() => favorites.refetch()}>Try again</Button></div>
            ) : saved.length ? (
              <div className="grid gap-6 md:grid-cols-2">
                {([['Meal ideas', 'meal'], ['Homemade drinks', 'drink']] as const).map(([title, kind]) => (
                  <section key={kind} aria-label={`Favorited ${title.toLowerCase()}`} className="grid min-w-0 content-start gap-4">
                    <h2 className="font-display text-xl text-foreground">{title}</h2>
                    {saved.filter((f) => f.kind === kind).map((f) => (
                      <div key={f.id} className="min-w-0">
                        <p className="mb-2 text-xs text-muted-foreground">Saved {new Date(f.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</p>
                        {favoriteCard(f.recipe, kind)}
                      </div>
                    ))}
                    {!saved.some((f) => f.kind === kind) && <p className="text-sm text-muted-foreground">No {kind === "meal" ? "meal" : "drink"} favorites yet.</p>}
                  </section>
                ))}
              </div>
            ) : null}
            {!favorites.isLoading && !favorites.isError && !!savedFlavors.length && (
              <section aria-label="Favorited flavor ideas" className="grid gap-3">
                <h2 className="font-display text-xl text-foreground">Add More Flavor</h2>
                <ul className="grid gap-3 md:grid-cols-2">{savedFlavors.map((f) => (
                  <li key={f.id} className="relative rounded-xl border bg-card p-4 pr-12">
                    <Button type="button" variant="ghost" size="icon" className="absolute right-2 top-2 text-primary" aria-label={`Unfavorite ${f.name}`} aria-pressed disabled={removeFlavor.isPending} onClick={() => removeFlavor.mutate(f.id)}><Heart className="size-4 fill-current" /></Button>
                    <p className="text-xs text-muted-foreground">Saved {new Date(f.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</p>
                    <h3 className="font-semibold text-foreground">{f.name}</h3>
                    {f.reason && <p className="mt-1 text-sm text-muted-foreground">{f.reason}</p>}
                    {!!f.recipeIdeas.length && <ul className="mt-2 space-y-3 text-sm text-foreground">{f.recipeIdeas.map((r, i) => <li key={i} className="space-y-1"><p>{r}</p><HighlightButton recipe={recipeFromTitle(r)} /></li>)}</ul>}
                  </li>))}</ul>
              </section>
            )}
            {!favorites.isLoading && !favorites.isError && !saved.length && !savedFlavors.length && <p className="py-6 text-center text-muted-foreground">No favorites yet.</p>}
          </DialogContent>
        </Dialog>
        {profile.isError && <p role="alert" className="text-sm text-destructive">Couldn't load your cooking preferences. <Button variant="link" onClick={() => profile.refetch()}>Try again</Button></p>}
        <form className={card} onSubmit={(e) => { e.preventDefault(); if (kitchenList.length >= 3 && !setPriority.isPending && profile.isSuccess) m.mutate(); }}>
          <label htmlFor="notes" className="mb-2 block font-semibold text-card-foreground">Preferences (optional)</label>
          <input id="notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. vegetarian, family of 4, under 30 minutes" className={input} />
          <Button type="submit" disabled={m.isPending || setPriority.isPending || !profile.isSuccess || kitchenList.length < 3} className="mt-4 h-auto w-full whitespace-normal py-3 font-semibold">
            <Sparkles className="size-4" /> {m.isPending ? "Cooking up ideas…" : "Get meal & drink ideas from my kitchen"}
          </Button>
        </form>
        {m.isPending && [0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-muted" />)}
        {!m.isPending && m.data?.error && <p className="rounded-2xl border border-destructive/40 bg-destructive/10 p-5 text-foreground">{m.data.error}</p>}
        {!m.isPending && m.isError && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-5 text-foreground">{m.error.message || "Something went wrong. Please try again."}</p>}
        {!m.isPending && !m.data && !m.isError && (
          <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed p-8 text-center text-muted-foreground">Meal and drink ideas from your kitchen will appear here.</div>
        )}
            {!m.isPending && plan && (
              <div className="grid gap-5">
                <p className="text-lg text-foreground">{plan.summary}</p>
                <div className="grid gap-6 xl:grid-cols-2">
                  {([["Meal ideas", plan.meals, "meal"], ["Homemade drinks", plan.drinks, "drink"]] as const).map(([title, list, kind]) => (
                    <section key={title} aria-label={title} className="grid h-fit gap-4">
                      <h2 className="font-display text-xl text-foreground">{title}</h2>
                      {list.map((meal) => favoriteCard(meal, kind, m.data?.priorityItems ?? []))}
                    </section>
                  ))}
                </div>
              </div>
            )}
      </section>
    </div>
  );
}
