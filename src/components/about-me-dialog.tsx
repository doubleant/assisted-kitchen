import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCookingProfile, cookingProfileOptions } from "@/hooks/use-cooking-profile";
import { cookingProfileSchema, type CookingProfile } from "@/lib/cooking-profile";
import { supabase } from "@/integrations/supabase/client";

export function AboutMeDialog({ userId, open, onOpenChange }: { userId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const profile = useCookingProfile(userId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><UserRound className="size-5" /> About Me</DialogTitle>
          <DialogDescription>Your household, tastes, and cooking routine.</DialogDescription>
        </DialogHeader>
        {profile.isPending ? <p className="text-sm text-muted-foreground">Loading your preferences…</p> : profile.isError ? (
          <div role="alert" className="text-sm text-destructive">Couldn't load your preferences. <Button variant="link" onClick={() => profile.refetch()}>Try again</Button></div>
        ) : <ProfileForm key={profile.data.updatedAt} userId={userId} initial={profile.data.preferences} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function ProfileForm({ userId, initial, onClose }: { userId: string; initial: CookingProfile; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const preferences = cookingProfileSchema.parse(draft);
      const { data, error } = await supabase.from("cooking_profiles").upsert({ user_id: userId, preferences, updated_at: new Date().toISOString() }).select("preferences,updated_at").single();
      if (error) throw error;
      return { preferences: cookingProfileSchema.parse(data.preferences), updatedAt: data.updated_at };
    },
    onSuccess: (profile) => { qc.setQueryData(cookingProfileOptions(userId).queryKey, profile); onClose(); },
    onError: () => setError("Couldn't save your preferences. Please check your answers and try again."),
  });
  const textFields = [
    ["diet", "Dietary preferences", "e.g. vegetarian, low sodium"],
    ["allergies", "Food allergies & intolerances", "e.g. peanuts, dairy, gluten"],
    ["dislikes", "Foods you avoid or dislike", "e.g. mushrooms, very spicy food"],
    ["cuisines", "Favorite cuisines & flavors", "e.g. Mexican, Mediterranean"],
    ["equipment", "Available cooking equipment", "e.g. stovetop, oven, air fryer"],
  ] as const;
  return (
    <form className="grid gap-5" onSubmit={(event) => { event.preventDefault(); setError(null); save.mutate(); }}>
      <fieldset disabled={save.isPending} className="grid min-w-0 gap-5">
        <div className="grid gap-2"><label htmlFor="profile-name" className="text-sm font-medium">Preferred name</label><Input id="profile-name" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2"><label htmlFor="profile-servings" className="text-sm font-medium">People you usually cook for</label><Input id="profile-servings" type="number" min={1} max={20} step={1} placeholder="No preference" value={draft.servings ?? ""} onChange={(e) => setDraft({ ...draft, servings: e.target.value === "" ? null : Number(e.target.value) })} /></div>
          <div className="grid gap-2"><label htmlFor="profile-time" className="text-sm font-medium">Usual cooking time (minutes)</label><Input id="profile-time" type="number" min={5} max={240} step={1} placeholder="No preference" value={draft.maxMinutes ?? ""} onChange={(e) => setDraft({ ...draft, maxMinutes: e.target.value === "" ? null : Number(e.target.value) })} /></div>
        </div>
        <div className="grid gap-2"><label htmlFor="profile-skill" className="text-sm font-medium">Cooking experience</label>
          <Select value={draft.skill} onValueChange={(value) => { const skill = cookingProfileSchema.shape.skill.parse(value); setDraft({ ...draft, skill }); }}>
            <SelectTrigger id="profile-skill"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="any">No preference</SelectItem><SelectItem value="beginner">Beginner</SelectItem><SelectItem value="comfortable">Comfortable with the basics</SelectItem><SelectItem value="experienced">Experienced cook</SelectItem></SelectContent>
          </Select>
        </div>
        {textFields.map(([key, label, placeholder]) => <div key={key} className="grid gap-2"><label htmlFor={`profile-${key}`} className="text-sm font-medium">{label}</label><Input id={`profile-${key}`} maxLength={300} placeholder={placeholder} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} /></div>)}
        <div className="grid gap-2"><label htmlFor="profile-goals" className="text-sm font-medium">Cooking goals & other needs</label><Textarea id="profile-goals" rows={3} maxLength={500} placeholder="e.g. budget-friendly meals, less food waste, meals for picky eaters" value={draft.goals} onChange={(e) => setDraft({ ...draft, goals: e.target.value })} /></div>
        <div className="grid gap-2"><label htmlFor="profile-healthGoals" className="text-sm font-medium">Health & dietary goals</label><Textarea id="profile-healthGoals" rows={3} maxLength={500} placeholder="e.g. more vegetables, more fiber, less added sugar" value={draft.healthGoals} onChange={(e) => setDraft({ ...draft, healthGoals: e.target.value })} /></div>
      </fieldset>
      <p className="text-xs text-muted-foreground">For allergies, always check ingredient labels and cross-contact risks before cooking.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}><Save className="size-4" /> {save.isPending ? "Saving…" : "Save preferences"}</Button></div>
    </form>
  );
}