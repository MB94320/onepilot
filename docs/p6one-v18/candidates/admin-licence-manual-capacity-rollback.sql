-- Restore the exact previously authorized assignment definition.
-- Existing subscription and audit records are retained.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $restore$
DECLARE
  v_command regprocedure := to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)');
  v_declaration_before constant text := $decl$  v_seats integer;
$decl$;
  v_declaration_after constant text := $decl$  v_seats integer;
  v_seats_used bigint;
  v_seats_reserved bigint;
$decl$;
  v_check_before constant text := $check$    ) RETURNING id INTO v_subscription_id;

    INSERT INTO public.authorization_audit_logs($check$;
  v_check_after constant text := $check$    ) RETURNING id INTO v_subscription_id;

    -- The organization row is already locked FOR UPDATE, as in membership and invitation commands.
    -- Read after insertion so the canonical projection also covers a first assignment.
    SELECT s.seats_used,s.seats_reserved INTO v_seats_used,v_seats_reserved
    FROM public.canonical_tenant_seats s
    WHERE s.organization_id=p_organization_id AND s.seats_limit=v_seats;
    IF NOT FOUND OR v_seats_used IS NULL OR v_seats_reserved IS NULL
       OR v_seats_used<0 OR v_seats_reserved<0
    THEN RAISE EXCEPTION 'SEAT_CAPACITY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
    IF v_seats_used+v_seats_reserved>v_seats
    THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;

    INSERT INTO public.authorization_audit_logs($check$;
  v_audit_before constant text := $audit$'billing_cycle','manual','status',p_status,'starts_at',v_start,'ends_at',p_ends_at,'seats_limit',v_seats)$audit$;
  v_audit_after constant text := $audit$'billing_cycle','manual','status',p_status,'starts_at',v_start,'ends_at',p_ends_at,'seats_limit',v_seats,
        'seats_used',v_seats_used,'seats_reserved',v_seats_reserved)$audit$;
  v_original text := pg_get_functiondef(v_command);
  v_body text;
BEGIN
  IF v_original IS NULL OR strpos(v_original,v_declaration_after)=0
     OR strpos(v_original,v_check_after)=0 OR strpos(v_original,v_audit_after)=0
  THEN RAISE EXCEPTION 'ADM18_SEAT_CAPACITY_ROLLBACK_MISMATCH'; END IF;

  SELECT replace(replace(replace(prosrc,v_declaration_after,v_declaration_before),
      v_check_after,v_check_before),v_audit_after,v_audit_before)
  INTO v_body FROM pg_proc WHERE oid=v_command;
  IF md5(v_body) IS DISTINCT FROM '0ceb165dc54960d4e05a11c376d94759'
  THEN RAISE EXCEPTION 'ADM18_SEAT_CAPACITY_ROLLBACK_MISMATCH'; END IF;
  EXECUTE replace(replace(replace(v_original,v_declaration_after,v_declaration_before),
    v_check_after,v_check_before),v_audit_after,v_audit_before);
END
$restore$;
COMMIT;