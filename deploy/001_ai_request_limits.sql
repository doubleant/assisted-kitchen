-- Apply in the EXISTING Supabase project's SQL editor as the database owner.
-- This is additive; it does not recreate or modify any kitchen tables.
-- Reapplying preserves configured limits and existing reservation counters.
BEGIN;

CREATE TABLE IF NOT EXISTS public.ai_request_limit_config (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  per_user_daily_limit integer NOT NULL DEFAULT 20 CHECK (per_user_daily_limit BETWEEN 0 AND 1000000),
  global_daily_limit integer NOT NULL DEFAULT 200 CHECK (global_daily_limit BETWEEN 0 AND 1000000),
  cooldown_seconds integer NOT NULL DEFAULT 30 CHECK (cooldown_seconds BETWEEN 0 AND 86400)
);

INSERT INTO public.ai_request_limit_config (singleton) VALUES (true)
ON CONFLICT (singleton) DO NOTHING;

-- Only the current UTC day's totals are retained. The last request time survives
-- a day change, so crossing midnight cannot bypass the cooldown.
CREATE TABLE IF NOT EXISTS public.ai_request_user_usage (
  user_id uuid PRIMARY KEY,
  usage_date date NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  last_request_at timestamptz,
  last_feature text CHECK (last_feature IN ('recipes', 'shopping'))
);

CREATE TABLE IF NOT EXISTS public.ai_request_global_usage (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  usage_date date NOT NULL,
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0)
);

ALTER TABLE public.ai_request_limit_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_request_user_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_request_global_usage ENABLE ROW LEVEL SECURITY;

-- No user-facing RLS policies: clients may reserve only through the checked RPC.
REVOKE ALL ON TABLE public.ai_request_limit_config, public.ai_request_user_usage,
  public.ai_request_global_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.ai_request_limit_config, public.ai_request_user_usage,
  public.ai_request_global_usage TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_ai_request(request_feature text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '5s'
AS $$
DECLARE
  requesting_user uuid := auth.uid();
  limits public.ai_request_limit_config%ROWTYPE;
  user_usage public.ai_request_user_usage%ROWTYPE;
  all_usage public.ai_request_global_usage%ROWTYPE;
  request_time timestamptz;
  request_day date;
  user_count integer;
  all_count integer;
BEGIN
  IF requesting_user IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AI_AUTH_REQUIRED';
  END IF;
  IF request_feature IS NULL OR request_feature NOT IN ('recipes', 'shopping') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'AI_FEATURE_INVALID';
  END IF;

  -- Every reservation takes this same lock before reading or changing counters.
  -- It serializes concurrent users/functions, so neither cap can be overspent.
  -- All checks and both increments commit in one RPC transaction. A raised error
  -- rolls the entire reservation back. Provider calls occur after RPC commit;
  -- failed provider calls deliberately do not refund accepted reservations.
  SELECT * INTO limits FROM public.ai_request_limit_config
  WHERE singleton = true FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AI_LIMIT_UNAVAILABLE';
  END IF;

  request_time := pg_catalog.clock_timestamp();
  request_day := (request_time AT TIME ZONE 'UTC')::date;

  INSERT INTO public.ai_request_user_usage (user_id, usage_date)
  VALUES (requesting_user, request_day) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.ai_request_global_usage (singleton, usage_date)
  VALUES (true, request_day) ON CONFLICT (singleton) DO NOTHING;

  SELECT * INTO STRICT user_usage FROM public.ai_request_user_usage
  WHERE user_id = requesting_user FOR UPDATE;
  SELECT * INTO STRICT all_usage FROM public.ai_request_global_usage
  WHERE singleton = true FOR UPDATE;

  user_count := CASE WHEN user_usage.usage_date = request_day THEN user_usage.request_count ELSE 0 END;
  all_count := CASE WHEN all_usage.usage_date = request_day THEN all_usage.request_count ELSE 0 END;

  IF user_count >= limits.per_user_daily_limit THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AI_LIMIT_USER_DAILY';
  END IF;
  IF all_count >= limits.global_daily_limit THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AI_LIMIT_GLOBAL_DAILY';
  END IF;
  IF user_usage.last_request_at IS NOT NULL
    AND request_time < user_usage.last_request_at + pg_catalog.make_interval(secs => limits.cooldown_seconds) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AI_LIMIT_COOLDOWN';
  END IF;

  UPDATE public.ai_request_user_usage
  SET usage_date = request_day, request_count = user_count + 1,
      last_request_at = request_time, last_feature = request_feature
  WHERE user_id = requesting_user;
  UPDATE public.ai_request_global_usage
  SET usage_date = request_day, request_count = all_count + 1
  WHERE singleton = true;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_ai_request(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_ai_request(text) TO authenticated;

COMMENT ON FUNCTION public.reserve_ai_request(text) IS
  'Atomically reserves one attempted AI request across recipe/shopping features. UTC daily caps; no refunds.';
COMMENT ON TABLE public.ai_request_limit_config IS
  'Admin-only AI limits. Set either daily limit to 0 to stop generation. Changes take effect on the next reservation.';

-- Refresh the API schema cache so the new RPC is discoverable immediately.
NOTIFY pgrst, 'reload schema';
COMMIT;
