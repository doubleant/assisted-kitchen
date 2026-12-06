import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cookingProfileSchema } from "@/lib/cooking-profile";

export function cookingProfileOptions(userId: string) {
  return queryOptions({
    queryKey: ["cooking-profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cooking_profiles").select("preferences,updated_at").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return { preferences: cookingProfileSchema.parse(data?.preferences ?? {}), updatedAt: data?.updated_at ?? "new" };
    },
  });
}

export function useCookingProfile(userId: string) {
  return useQuery(cookingProfileOptions(userId));
}