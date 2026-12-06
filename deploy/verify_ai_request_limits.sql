-- OPTIONAL: run as the database owner on a TEST database after installing 001.
-- This script changes counters/config temporarily and ROLLS BACK at the end.
-- Do not run against production: its transaction can briefly block reservations.
-- It verifies functional limits/permissions; concurrent-request load testing is
-- still required separately before production if the locking design changes.
BEGIN;

DO $$
DECLARE
  first_user uuid := gen_random_uuid();
  second_user uuid := gen_random_uuid();
  third_user uuid := gen_random_uuid();
  observed integer;
  today date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
  IF has_table_privilege('authenticated', 'public.ai_request_limit_config', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.ai_request_user_usage', 'INSERT')
    OR has_table_privilege('authenticated', 'public.ai_request_global_usage', 'UPDATE')
    OR has_table_privilege('anon', 'public.ai_request_user_usage', 'SELECT')
    OR has_function_privilege('anon', 'public.reserve_ai_request(text)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.reserve_ai_request(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'AI limit permission checks failed';
  END IF;

  UPDATE public.ai_request_limit_config SET per_user_daily_limit = 1,
    global_daily_limit = 2, cooldown_seconds = 0 WHERE singleton = true;
  INSERT INTO public.ai_request_global_usage (singleton, usage_date, request_count)
  VALUES (true, today, 0) ON CONFLICT (singleton)
  DO UPDATE SET usage_date = today, request_count = 0;

  -- Simulate an authenticated request's trusted JWT claims inside this owner-only
  -- test transaction. Real clients cannot set these values through the RPC.
  PERFORM set_config('request.jwt.claim.sub', first_user::text, true);
  PERFORM public.reserve_ai_request('recipes');
  BEGIN
    PERFORM public.reserve_ai_request('shopping');
    RAISE EXCEPTION 'Expected the shared per-user daily cap';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'AI_LIMIT_USER_DAILY' THEN RAISE; END IF;
  END;
  SELECT request_count INTO observed FROM public.ai_request_global_usage WHERE singleton = true;
  IF observed <> 1 THEN RAISE EXCEPTION 'A rejected reservation consumed global quota'; END IF;

  PERFORM set_config('request.jwt.claim.sub', second_user::text, true);
  PERFORM public.reserve_ai_request('shopping');
  PERFORM set_config('request.jwt.claim.sub', third_user::text, true);
  BEGIN
    PERFORM public.reserve_ai_request('recipes');
    RAISE EXCEPTION 'Expected the global daily cap';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'AI_LIMIT_GLOBAL_DAILY' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM public.ai_request_user_usage WHERE user_id = third_user) THEN
    RAISE EXCEPTION 'Rejected reservation did not roll back its new user counter';
  END IF;

  UPDATE public.ai_request_limit_config SET per_user_daily_limit = 10,
    global_daily_limit = 10, cooldown_seconds = 30 WHERE singleton = true;
  PERFORM set_config('request.jwt.claim.sub', first_user::text, true);
  BEGIN
    PERFORM public.reserve_ai_request('shopping');
    RAISE EXCEPTION 'Expected cooldown shared across features';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'AI_LIMIT_COOLDOWN' THEN RAISE; END IF;
  END;

  -- Yesterday's counts reset, but a recent request still enforces cooldown.
  UPDATE public.ai_request_user_usage SET usage_date = today - 1,
    request_count = 999, last_request_at = clock_timestamp() WHERE user_id = first_user;
  UPDATE public.ai_request_global_usage SET usage_date = today - 1,
    request_count = 999 WHERE singleton = true;
  BEGIN
    PERFORM public.reserve_ai_request('recipes');
    RAISE EXCEPTION 'Expected cooldown across the UTC day boundary';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'AI_LIMIT_COOLDOWN' THEN RAISE; END IF;
  END;
  UPDATE public.ai_request_user_usage SET last_request_at = clock_timestamp() - interval '31 seconds'
  WHERE user_id = first_user;
  PERFORM public.reserve_ai_request('recipes');
  SELECT request_count INTO observed FROM public.ai_request_user_usage WHERE user_id = first_user;
  IF observed <> 1 THEN RAISE EXCEPTION 'User daily quota did not reset'; END IF;
  SELECT request_count INTO observed FROM public.ai_request_global_usage WHERE singleton = true;
  IF observed <> 1 THEN RAISE EXCEPTION 'Global daily quota did not reset'; END IF;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{}', true);
  BEGIN
    PERFORM public.reserve_ai_request('recipes');
    RAISE EXCEPTION 'Expected authentication requirement';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    IF SQLERRM <> 'AI_AUTH_REQUIRED' THEN RAISE; END IF;
  END;

  RAISE NOTICE 'AI limiter functional and permission checks passed; all changes will be rolled back.';
END;
$$;

ROLLBACK;
