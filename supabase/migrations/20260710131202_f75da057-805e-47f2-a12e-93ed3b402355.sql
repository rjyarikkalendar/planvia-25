CREATE OR REPLACE FUNCTION public.can_create_plan(_user_id uuid, _ip_hash text, _fingerprint text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count int;
  v_limit int;
BEGIN
  -- Authorized user
  IF _user_id IS NOT NULL THEN
    IF public.has_role(_user_id, 'admin') THEN
      RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', -1, 'tier', 'admin');
    END IF;

    IF public.has_active_subscription(_user_id) THEN
      RETURN jsonb_build_object('allowed', true, 'used', 0, 'limit', -1, 'tier', 'plus');
    END IF;

    SELECT COUNT(*)::int INTO v_count
    FROM public.trip_plans
    WHERE user_id = _user_id
      AND access = 'PERSON'::access;

    v_limit := 5;
    IF v_count >= v_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'upgrade_required',
        'used', v_count,
        'limit', v_limit,
        'tier', 'free'
      );
    END IF;

    RETURN jsonb_build_object(
      'allowed', true,
      'used', v_count,
      'limit', v_limit,
      'tier', 'free'
    );
  END IF;

  -- Anonymous: allow up to 5 by ip_hash OR fingerprint (gentle nudge only)
  IF _ip_hash IS NULL AND _fingerprint IS NULL THEN
    -- No identity signal at all — still allow one plan; server-side abuse is
    -- constrained by other rate limits and the 24h cleanup of TEMPORARY plans.
    RETURN jsonb_build_object(
      'allowed', true,
      'used', 0,
      'limit', 5,
      'tier', 'anon'
    );
  END IF;

  SELECT COUNT(*)::int INTO v_count
  FROM public.plan_creation_log
  WHERE user_id IS NULL
    AND (
      (_ip_hash IS NOT NULL AND ip_hash = _ip_hash)
      OR (_fingerprint IS NOT NULL AND fingerprint = _fingerprint)
    );

  v_limit := 5;
  IF v_count >= v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'login_required',
      'used', v_count,
      'limit', v_limit,
      'tier', 'anon'
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'used', v_count,
    'limit', v_limit,
    'tier', 'anon'
  );
END;
$function$;