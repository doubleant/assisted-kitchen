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
  DELETE FROM public.kitchen_items WHERE id = src.id;
  RETURN target_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.rename_kitchen_item(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.rename_kitchen_item(uuid, text) TO authenticated;