ALTER POLICY "Premium owners read usage" ON public.kitchen_usage USING (user_id = (select auth.uid()));
ALTER POLICY "Premium owners select shopping" ON public.shopping_items USING (user_id = (select auth.uid()));
ALTER POLICY "Premium owners insert shopping" ON public.shopping_items WITH CHECK (user_id = (select auth.uid()));
ALTER POLICY "Premium owners update shopping" ON public.shopping_items USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
ALTER POLICY "Premium owners delete shopping" ON public.shopping_items USING (user_id = (select auth.uid()));
ALTER POLICY "Premium owners select recommendations" ON public.premium_recommendations USING (user_id = (select auth.uid()));
ALTER POLICY "Premium owners insert recommendations" ON public.premium_recommendations WITH CHECK (user_id = (select auth.uid()));
ALTER POLICY "Premium owners update recommendations" ON public.premium_recommendations USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
ALTER POLICY "Premium owners delete recommendations" ON public.premium_recommendations USING (user_id = (select auth.uid()));
CREATE OR REPLACE FUNCTION public.add_shopping_item(item_name text, item_reason text DEFAULT '', item_source text DEFAULT 'manual') RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 INSERT INTO public.shopping_items (name, reason, source) VALUES (regexp_replace(btrim(item_name), '\s+', ' ', 'g'), item_reason, item_source)
 ON CONFLICT (user_id, item_key) DO UPDATE SET quantity = LEAST(public.shopping_items.quantity + 1, 99);
END; $$;
CREATE OR REPLACE FUNCTION public.purchase_shopping_item(shopping_id uuid) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE purchased public.shopping_items;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 DELETE FROM public.shopping_items WHERE id = shopping_id AND user_id = (select auth.uid()) RETURNING * INTO purchased;
 IF NOT FOUND THEN RAISE EXCEPTION 'Shopping item not found'; END IF;
 PERFORM public.add_kitchen_items(array_fill(purchased.name, ARRAY[purchased.quantity]));
END; $$;
COMMENT ON TABLE public.premium_access IS 'DEPRECATED: Premium tools are free for all signed-in users; this table is no longer used for access.';
COMMENT ON FUNCTION public.has_premium_access() IS 'DEPRECATED: no longer used; kitchen tools require sign-in only.';