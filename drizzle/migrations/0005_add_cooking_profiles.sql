CREATE TABLE public.cooking_profiles (
 user_id uuid PRIMARY KEY DEFAULT auth.uid(),
 preferences jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(preferences) = 'object'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cooking_profiles TO authenticated;
GRANT ALL ON public.cooking_profiles TO service_role;
ALTER TABLE public.cooking_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read cooking profiles" ON public.cooking_profiles FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Owners create cooking profiles" ON public.cooking_profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners update cooking profiles" ON public.cooking_profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners delete cooking profiles" ON public.cooking_profiles FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);