CREATE OR REPLACE FUNCTION public.track_kitchen_usage()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE amount_used integer; normalized_name text;
BEGIN
 IF current_setting('app.kitchen_merge', true) = 'on' THEN RETURN NULL; END IF;
 IF TG_OP = 'DELETE' THEN amount_used := OLD.quantity; ELSE amount_used := OLD.quantity - NEW.quantity; END IF;
 IF amount_used > 0 THEN
  normalized_name := lower(regexp_replace(btrim(OLD.name), '\s+', ' ', 'g'));
  INSERT INTO public.kitchen_usage (user_id, item_key, name, units_used, last_used_at) VALUES (OLD.user_id, normalized_name, OLD.name, amount_used, now())
  ON CONFLICT (user_id, item_key) DO UPDATE SET units_used = public.kitchen_usage.units_used + EXCLUDED.units_used, last_used_at = EXCLUDED.last_used_at;
 END IF;
 RETURN NULL;
END; $function$;

CREATE OR REPLACE FUNCTION public.rename_kitchen_item(item_id uuid, new_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  clean text := regexp_replace(btrim(new_name), '\s+', ' ', 'g');
  src public.kitchen_items;
  target_id uuid;
BEGIN
  IF char_length(clean) < 1 OR char_length(clean) > 200 THEN RAISE EXCEPTION 'invalid name'; END IF;
  SELECT * INTO src FROM public.kitchen_items WHERE id = item_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'item not found'; END IF;
  SELECT id INTO target_id FROM public.kitchen_items
    WHERE user_id = src.user_id AND id <> src.id AND lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) = lower(clean) FOR UPDATE;
  IF target_id IS NULL THEN
    UPDATE public.kitchen_items SET name = clean WHERE id = src.id;
    RETURN src.id;
  END IF;
  UPDATE public.kitchen_items SET quantity = quantity + src.quantity, is_priority = is_priority OR src.is_priority WHERE id = target_id;
  PERFORM set_config('app.kitchen_merge', 'on', true);
  DELETE FROM public.kitchen_items WHERE id = src.id;
  PERFORM set_config('app.kitchen_merge', 'off', true);
  RETURN target_id;
END $$;