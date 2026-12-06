ALTER TABLE public.kitchen_items ADD COLUMN quantity integer NOT NULL DEFAULT 1;
WITH totals AS (SELECT user_id, lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) AS item_key, (array_agg(id ORDER BY created_at, id))[1] AS keep_id, sum(quantity)::integer AS total FROM public.kitchen_items GROUP BY user_id, lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) UPDATE public.kitchen_items k SET quantity = t.total FROM totals t WHERE k.id = t.keep_id;
WITH ranked AS (SELECT id, row_number() OVER (PARTITION BY user_id, lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) ORDER BY created_at, id) AS position FROM public.kitchen_items) DELETE FROM public.kitchen_items WHERE id IN (SELECT id FROM ranked WHERE position > 1);
ALTER TABLE public.kitchen_items ADD CONSTRAINT kitchen_items_positive_quantity CHECK (quantity > 0);
CREATE UNIQUE INDEX kitchen_items_user_name_unique ON public.kitchen_items (user_id, lower(regexp_replace(btrim(name), '\s+', ' ', 'g')));
GRANT UPDATE ON public.kitchen_items TO authenticated;
CREATE POLICY "Own items update" ON public.kitchen_items FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()) AND char_length(name) BETWEEN 1 AND 200);
CREATE FUNCTION public.add_kitchen_items(item_names text[]) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE item_name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF cardinality(item_names) > 200 THEN RAISE EXCEPTION 'Too many items'; END IF;
  FOREACH item_name IN ARRAY item_names LOOP
    item_name := regexp_replace(btrim(item_name), '\s+', ' ', 'g');
    IF item_name IS NULL OR char_length(item_name) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid item name'; END IF;
    INSERT INTO public.kitchen_items (user_id, name, quantity) VALUES (auth.uid(), item_name, 1)
    ON CONFLICT (user_id, lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) DO UPDATE SET quantity = public.kitchen_items.quantity + 1;
  END LOOP;
END;
$$;
CREATE FUNCTION public.adjust_kitchen_quantity(item_id uuid, delta integer) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE current_quantity integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF delta IS NULL OR delta NOT IN (-1, 1) THEN RAISE EXCEPTION 'Invalid quantity change'; END IF;
  SELECT quantity INTO current_quantity FROM public.kitchen_items WHERE id = item_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF current_quantity + delta = 0 THEN
    DELETE FROM public.kitchen_items WHERE id = item_id AND user_id = auth.uid();
    RETURN 0;
  END IF;
  UPDATE public.kitchen_items SET quantity = current_quantity + delta WHERE id = item_id AND user_id = auth.uid();
  RETURN current_quantity + delta;
END;
$$;
REVOKE ALL ON FUNCTION public.add_kitchen_items(text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.adjust_kitchen_quantity(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_kitchen_items(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_kitchen_quantity(uuid, integer) TO authenticated;