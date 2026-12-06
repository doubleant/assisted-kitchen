import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { cleanItemName, kitchenItemKey, parseGroceryOrder } from "@/lib/kitchen";
import type { UsageItem } from "@/lib/premium-insights";

export type CommonItem = { key: string; name: string; orders: number; used: number };

/** Items bought in 2+ orders or used 2+ times that are not in the kitchen, on the list, or dismissed. */
export function commonMissingItems(orders: readonly { items: string[] }[], usage: readonly UsageItem[], exclude: readonly string[]): CommonItem[] {
  const map = new Map<string, CommonItem>();
  for (const order of orders) {
    const seen = new Set<string>();
    for (const line of parseGroceryOrder(order.items.join("\n"))) {
      const name = cleanItemName(line.name); const key = kitchenItemKey(name);
      if (!key || seen.has(key)) continue; seen.add(key);
      const entry = map.get(key) ?? { key, name, orders: 0, used: 0 };
      entry.orders += 1; map.set(key, entry);
    }
  }
  for (const u of usage) {
    const entry = map.get(u.item_key) ?? { key: u.item_key, name: u.name, orders: 0, used: 0 };
    entry.used = u.units_used; map.set(u.item_key, entry);
  }
  const skip = new Set(exclude.map(kitchenItemKey));
  return [...map.values()].filter((i) => (i.orders >= 2 || i.used >= 2) && !skip.has(i.key))
    .sort((a, b) => b.orders + b.used - (a.orders + a.used) || a.name.localeCompare(b.name));
}

export function ShoppingRecommendations({ userId, usage, kitchen, shopping, addButton }: {
  userId: string; usage: readonly UsageItem[]; kitchen: readonly { name: string }[]; shopping: readonly { name: string }[];
  addButton: (name: string, reason: string, source: "restock") => ReactNode;
}) {
  const qc = useQueryClient();
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const hide = (key: string) => setHidden((prev) => new Set(prev).add(key));
  const declineKey = ["restock-declines", userId];
  const orders = useQuery({ queryKey: ["orders-items", userId], queryFn: async () => {
    const { data, error } = await supabase.from("grocery_orders").select("items").order("created_at", { ascending: false }).limit(100);
    if (error) throw error; return data;
  } });
  const declines = useQuery({ queryKey: declineKey, queryFn: async () => {
    const { data, error } = await supabase.from("restock_declines").select("name,item_key").eq("user_id", userId).order("created_at", { ascending: false });
    if (error) throw error; return data;
  } });
  const dismiss = useMutation({ mutationFn: async (name: string) => {
    const { error } = await supabase.from("restock_declines").insert({ user_id: userId, name });
    if (error) throw error;
  }, onSuccess: async () => { await qc.invalidateQueries({ queryKey: declineKey }); } });
  if (orders.isPending || declines.isPending) return <p className="text-sm text-muted-foreground">Loading recommendations…</p>;
  if (orders.isError || declines.isError) return <p role="alert" className="text-sm text-destructive">Couldn't load recommendations.</p>;
  const items = commonMissingItems(orders.data, usage, [...kitchen, ...shopping, ...declines.data].map((i) => i.name)).filter((i) => !hidden.has(i.key)).slice(0, 10);
  const reason = (i: CommonItem) => [i.orders >= 2 && `Bought in ${i.orders} orders`, i.used >= 2 && `used ${i.used} times`].filter(Boolean).join(" · ") + " · Not in your kitchen";
  return <section className="space-y-2">
    <h3 className="font-display text-lg text-foreground">Recommended for you</h3>
    {dismiss.isError && <p role="alert" className="text-sm text-destructive">Couldn't dismiss that item. Please try again.</p>}
    {items.length ? <ul className="divide-y">{items.map((i) => <li key={i.key} className="relative py-3 pr-10">
      <p className="break-words text-sm font-medium text-foreground">{i.name}</p>
      <p className="mt-1 text-xs text-muted-foreground">{reason(i)}</p>
      <div onClickCapture={() => hide(i.key)}>{addButton(i.name, reason(i), "restock")}</div>
      <Button variant="ghost" size="icon" className="absolute right-0 top-2" aria-label={`Dismiss ${i.name}`} onClick={() => { hide(i.key); dismiss.mutate(i.name); }}><X className="size-4" /></Button>
    </li>)}</ul> : <p className="text-sm text-muted-foreground">No recommendations right now. Items you buy or use often show up here when they run out.</p>}
  </section>;
}
