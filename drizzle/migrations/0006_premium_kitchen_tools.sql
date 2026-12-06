CREATE TABLE public.premium_access (
 user_id uuid PRIMARY KEY,
 valid_until timestamptz NOT NULL,
 source text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.premium_access TO authenticated;
GRANT ALL ON public.premium_access TO service_role;
ALTER TABLE public.premium_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read premium access" ON public.premium_access FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE FUNCTION public.has_premium_access() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT EXISTS (SELECT 1 FROM public.premium_access WHERE user_id = (select auth.uid()) AND valid_until > now()); $$;
REVOKE ALL ON FUNCTION public.has_premium_access() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_premium_access() TO authenticated, service_role;
CREATE TABLE public.kitchen_usage (
 user_id uuid NOT NULL,
 item_key text NOT NULL,
 name text NOT NULL,
 units_used integer NOT NULL DEFAULT 0 CHECK (units_used >= 0),
 last_used_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, item_key)
);
GRANT SELECT ON public.kitchen_usage TO authenticated;
GRANT ALL ON public.kitchen_usage TO service_role;
ALTER TABLE public.kitchen_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Premium owners read usage" ON public.kitchen_usage FOR SELECT TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE FUNCTION public.track_kitchen_usage() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE amount_used integer; normalized_name text;
BEGIN
 IF TG_OP = 'DELETE' THEN amount_used := OLD.quantity; ELSE amount_used := OLD.quantity - NEW.quantity; END IF;
 IF amount_used > 0 THEN
  normalized_name := lower(regexp_replace(btrim(OLD.name), '\s+', ' ', 'g'));
  INSERT INTO public.kitchen_usage (user_id, item_key, name, units_used, last_used_at) VALUES (OLD.user_id, normalized_name, OLD.name, amount_used, now())
  ON CONFLICT (user_id, item_key) DO UPDATE SET units_used = public.kitchen_usage.units_used + EXCLUDED.units_used, last_used_at = EXCLUDED.last_used_at;
 END IF;
 RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.track_kitchen_usage() FROM public, anon, authenticated;
CREATE TRIGGER kitchen_usage_on_decrease AFTER UPDATE OF quantity ON public.kitchen_items FOR EACH ROW EXECUTE FUNCTION public.track_kitchen_usage();
CREATE TRIGGER kitchen_usage_on_removal AFTER DELETE ON public.kitchen_items FOR EACH ROW EXECUTE FUNCTION public.track_kitchen_usage();
CREATE TABLE public.shopping_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL DEFAULT auth.uid(),
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
 item_key text GENERATED ALWAYS AS (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) STORED,
 quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
 reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 1000),
 source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','restock','sauce','goals')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, item_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shopping_items TO authenticated;
GRANT ALL ON public.shopping_items TO service_role;
ALTER TABLE public.shopping_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Premium owners select shopping" ON public.shopping_items FOR SELECT TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE POLICY "Premium owners insert shopping" ON public.shopping_items FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE POLICY "Premium owners update shopping" ON public.shopping_items FOR UPDATE TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access())) WITH CHECK (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE POLICY "Premium owners delete shopping" ON public.shopping_items FOR DELETE TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE INDEX shopping_items_user_created_idx ON public.shopping_items (user_id, created_at DESC);
CREATE TABLE public.premium_recommendations (
 user_id uuid PRIMARY KEY DEFAULT auth.uid(),
 result jsonb NOT NULL CHECK (jsonb_typeof(result) = 'object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.premium_recommendations TO authenticated;
GRANT ALL ON public.premium_recommendations TO service_role;
ALTER TABLE public.premium_recommendations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Premium owners select recommendations" ON public.premium_recommendations FOR SELECT TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE POLICY "Premium owners insert recommendations" ON public.premium_recommendations FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE POLICY "Premium owners update recommendations" ON public.premium_recommendations FOR UPDATE TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access())) WITH CHECK (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE POLICY "Premium owners delete recommendations" ON public.premium_recommendations FOR DELETE TO authenticated USING (user_id = (select auth.uid()) AND (select public.has_premium_access()));
CREATE FUNCTION public.add_shopping_item(item_name text, item_reason text DEFAULT '', item_source text DEFAULT 'manual') RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
 IF NOT public.has_premium_access() THEN RAISE EXCEPTION 'Premium access required'; END IF;
 INSERT INTO public.shopping_items (name, reason, source) VALUES (regexp_replace(btrim(item_name), '\s+', ' ', 'g'), item_reason, item_source)
 ON CONFLICT (user_id, item_key) DO UPDATE SET quantity = LEAST(public.shopping_items.quantity + 1, 99);
END; $$;
REVOKE ALL ON FUNCTION public.add_shopping_item(text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_shopping_item(text,text,text) TO authenticated;
CREATE FUNCTION public.purchase_shopping_item(shopping_id uuid) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE purchased public.shopping_items;
BEGIN
 IF NOT public.has_premium_access() THEN RAISE EXCEPTION 'Premium access required'; END IF;
 DELETE FROM public.shopping_items WHERE id = shopping_id AND user_id = (select auth.uid()) RETURNING * INTO purchased;
 IF NOT FOUND THEN RAISE EXCEPTION 'Shopping item not found'; END IF;
 PERFORM public.add_kitchen_items(array_fill(purchased.name, ARRAY[purchased.quantity]));
END; $$;
REVOKE ALL ON FUNCTION public.purchase_shopping_item(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.purchase_shopping_item(uuid) TO authenticated;