import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, Crown, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PremiumWorkspace } from "@/components/premium-dialog";
import { AboutMeDialog } from "@/components/about-me-dialog";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/premium")({
  head: () => ({ meta: [
    { title: "Premium Kitchen Tools — What's In My Kitchen" },
    { name: "description", content: "Plan meals from your kitchen groceries, save recipes by date, track ingredient usage, and get free personalized shopping ideas." },
    { property: "og:title", content: "Free Premium Kitchen Tools — What's In My Kitchen" },
    { property: "og:description", content: "Your private meal planner, kitchen usage, shopping list, and food suggestions tailored to your cooking goals and dietary needs." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: PremiumPage,
});

function PremiumPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setReady(true); });
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  return <main className="min-h-screen"><div className="mx-auto max-w-4xl px-5 py-10 md:py-14">
    <nav className="mb-8 flex flex-wrap justify-between gap-3" aria-label="Kitchen tools navigation"><Button asChild variant="outline"><Link to="/"><ArrowLeft className="size-4" /> My kitchen</Link></Button>{session && <Button variant="outline" onClick={() => setAboutOpen(true)}><UserRound className="size-4" /> About Me</Button>}</nav>
    <header className="mb-8"><h1 className="flex items-center gap-3 font-display text-3xl text-foreground md:text-4xl"><Crown className="size-7 shrink-0 text-primary" /> Kitchen Premium</h1><p className="mt-3 text-muted-foreground">Free · No subscription required</p></header>
    {!ready ? <p className="text-muted-foreground">Loading…</p> : session ? <><PremiumWorkspace key={session.user.id} userId={session.user.id} onEditProfile={() => setAboutOpen(true)} /><AboutMeDialog userId={session.user.id} open={aboutOpen} onOpenChange={setAboutOpen} /></> : <Button asChild><Link to="/">Sign in to your kitchen tools</Link></Button>}
  </div></main>;
}