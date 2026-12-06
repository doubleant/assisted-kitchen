CREATE TABLE public.planned_meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  planned_date date NOT NULL,
  meal_slot text NOT NULL DEFAULT 'Dinner' CHECK (meal_slot IN ('Breakfast','Lunch','Dinner','Snack')),
  recipe jsonb NOT NULL CHECK (jsonb_typeof(recipe) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planned_meals TO authenticated;
GRANT ALL ON public.planned_meals TO service_role;
ALTER TABLE public.planned_meals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners can read planned meals" ON public.planned_meals FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owners can create planned meals" ON public.planned_meals FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owners can edit planned meals" ON public.planned_meals FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owners can remove planned meals" ON public.planned_meals FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE INDEX planned_meals_owner_date_idx ON public.planned_meals(user_id, planned_date);