CREATE TABLE public.restock_declines (
 user_id uuid NOT NULL DEFAULT auth.uid(),
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
 item_key text GENERATED ALWAYS AS (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) STORED,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, item_key)
);
GRANT SELECT, INSERT, DELETE ON public.restock_declines TO authenticated;
GRANT ALL ON public.restock_declines TO service_role;
ALTER TABLE public.restock_declines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read restock declines" ON public.restock_declines FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners decline restock" ON public.restock_declines FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners restore restock" ON public.restock_declines FOR DELETE TO authenticated USING (user_id = (select auth.uid()));