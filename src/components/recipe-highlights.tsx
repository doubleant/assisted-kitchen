import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Highlighter } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { savedRecipe } from "@/lib/favorites";
import { highlightKey } from "@/lib/recipe-organization";
import type { Idea } from "@/lib/meals";

const HighlightUser = createContext<string | null>(null);

export function RecipeHighlightsProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return <HighlightUser.Provider value={userId}>{children}</HighlightUser.Provider>;
}

export function useRecipeHighlights() {
  const userId = useContext(HighlightUser);
  return useQuery({
    queryKey: ["recipe-highlights", userId], enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase.from("recipe_highlights").select("id,recipe_key,recipe").eq("user_id", userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data.flatMap((row) => { const recipe = savedRecipe(row.recipe); return recipe ? [{ ...row, recipe }] : []; });
    },
  });
}

export function HighlightButton({ recipe }: { recipe: Idea }) {
  const userId = useContext(HighlightUser);
  const qc = useQueryClient();
  const highlights = useRecipeHighlights();
  const existing = highlights.data?.find((row) => row.recipe_key === highlightKey(recipe));
  const toggle = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Sign in to highlight recipes.");
      const { error } = existing
        ? await supabase.from("recipe_highlights").delete().eq("id", existing.id).eq("user_id", userId)
        : await supabase.from("recipe_highlights").insert({ user_id: userId, recipe_key: highlightKey(recipe), recipe });
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["recipe-highlights", userId] }),
  });
  if (!userId) return null;
  return <div className="min-w-0"><Button type="button" variant="outline" size="sm" className={existing ? "border-blue-600 bg-blue-600 text-white hover:bg-blue-700 hover:text-white" : undefined} aria-label={`Highlight ${recipe.name}`} aria-pressed={Boolean(existing)} disabled={toggle.isPending || !highlights.isSuccess} onClick={() => toggle.mutate()}><Highlighter className="size-4" />{existing ? "Highlighted" : "Highlight"}</Button>{(toggle.isError || highlights.isError) && <p role="alert" className="mt-1 text-xs text-destructive">Couldn't update Highlights. Please try again.</p>}</div>;
}