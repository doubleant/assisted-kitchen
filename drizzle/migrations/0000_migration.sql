CREATE TABLE public.grocery_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  items text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.kitchen_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX grocery_orders_created_at_idx ON public.grocery_orders (created_at DESC);
CREATE INDEX kitchen_items_created_at_idx ON public.kitchen_items (created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.grocery_orders, public.kitchen_items TO anon, authenticated;
GRANT ALL ON public.grocery_orders, public.kitchen_items TO service_role;
ALTER TABLE public.grocery_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Shared kitchen orders read" ON public.grocery_orders FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Shared kitchen orders add" ON public.grocery_orders FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Shared kitchen orders remove" ON public.grocery_orders FOR DELETE TO anon, authenticated USING (true);
CREATE POLICY "Shared kitchen items read" ON public.kitchen_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Shared kitchen items add" ON public.kitchen_items FOR INSERT TO anon, authenticated WITH CHECK (char_length(name) BETWEEN 1 AND 200);
CREATE POLICY "Shared kitchen items remove" ON public.kitchen_items FOR DELETE TO anon, authenticated USING (true);