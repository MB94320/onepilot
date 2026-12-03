-- Invoked by the Founder fixture while the V5.2 catalogue is active.
ALTER TABLE public.platform_subscriptions
  ADD COLUMN IF NOT EXISTS starts_at timestamptz NOT NULL DEFAULT '2000-01-01',
  ADD COLUMN IF NOT EXISTS ends_at timestamptz;
INSERT INTO public.platform_plan_versions(id,version)
  SELECT '40000000-0000-4000-8000-000000000001',3
  WHERE NOT EXISTS (SELECT FROM public.platform_plan_versions
                    WHERE id='40000000-0000-4000-8000-000000000001');

\ir admin-licence-subscription-window.sql

DO $test$
DECLARE
  v_org constant uuid := 'd3600000-0000-4000-8002-000000000000';
  v_other constant uuid := 'd3600000-0000-4000-8003-000000000000';
  v_outside constant uuid := 'd3600000-0000-4000-8004-000000000000';
  v_case record;
  v_decision jsonb;
BEGIN
  PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000002',true);
  PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
  FOR v_case IN SELECT * FROM (VALUES
    ('active','-1 day'::interval,NULL::interval,true,true),
    ('trialing','-1 day','1 day',true,true),
    ('trialing','1 day','2 days',true,false),
    ('trialing','-2 days','-1 day',true,false),
    ('active','-2 days','0 days',true,false),
    ('active','-2 days','-1 day',true,false),
    ('active','0 days','1 day',true,true),
    ('active','-1 day',NULL,false,false),
    ('canceled','-1 day',NULL,true,false)
  ) AS cases(status,start_in,end_in,is_current,allowed)
  LOOP
    UPDATE public.platform_subscriptions
    SET status=v_case.status, is_current=v_case.is_current,
        starts_at=statement_timestamp()+v_case.start_in, ends_at=statement_timestamp()+v_case.end_in
    WHERE organization_id=v_org;
    SET LOCAL ROLE authenticated;
    v_decision := public.p6one_authorization_decision(v_org,'finance','READ');
    IF (v_decision->>'allowed')::boolean IS DISTINCT FROM v_case.allowed
       OR p6one_commercial.feature_entitled(v_org,'module.finance') IS DISTINCT FROM v_case.allowed
       OR (v_case.allowed AND v_decision->>'source' IS DISTINCT FROM 'role')
       OR (NOT v_case.allowed AND v_decision->>'code' IS DISTINCT FROM 'ENTITLEMENT_DENIED')
       OR public.p6one_authorize(v_org,'finance','APPROVE')
       OR public.p6one_authorize(v_other,'finance','READ')
       OR p6one_commercial.feature_entitled(v_other,'module.finance')
    THEN RAISE EXCEPTION 'ADM18 window contract failed: %, %',v_case,v_decision; END IF;
    RESET ROLE;
  END LOOP;

  UPDATE public.platform_subscriptions SET status='trialing', is_current=true,
    starts_at=statement_timestamp()-interval '2 days', ends_at=statement_timestamp()-interval '1 day'
    WHERE organization_id=v_org;
  PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000001',true);
  PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000001',true);
  SET LOCAL ROLE authenticated;
  IF NOT public.p6one_authorize(v_org,'finance','READ')
     OR NOT p6one_commercial.feature_entitled(v_org,'module.finance')
     OR NOT p6one_commercial.feature_entitled(v_other,'feature.quality_advanced')
     OR public.p6one_authorize(v_outside,'finance','READ')
     OR p6one_commercial.feature_entitled(v_outside,'module.finance')
  THEN RAISE EXCEPTION 'ADM18 changed Founder authority'; END IF;
  PERFORM set_config('fixture.aal','aal1',true);
  IF public.p6one_authorize(v_org,'finance','READ')
     OR p6one_commercial.feature_entitled(v_other,'feature.quality_advanced')
  THEN RAISE EXCEPTION 'ADM18 removed Founder AAL2 guard'; END IF;
  RESET ROLE;
END
$test$;

\ir admin-licence-subscription-window-rollback.sql

DO $test$
DECLARE v_org constant uuid := 'd3600000-0000-4000-8002-000000000000';
BEGIN
  PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000002',true);
  PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
  SET LOCAL ROLE authenticated;
  IF NOT public.p6one_authorize(v_org,'finance','READ')
     OR NOT p6one_commercial.feature_entitled(v_org,'module.finance')
  THEN RAISE EXCEPTION 'ADM18 baseline behaviour was not restored'; END IF;
  RESET ROLE;
  IF NOT EXISTS (
    SELECT FROM public.platform_subscriptions WHERE organization_id=v_org
      AND status='trialing' AND is_current AND ends_at<statement_timestamp()
  ) THEN RAISE EXCEPTION 'ADM18 rollback altered subscription data'; END IF;
  UPDATE public.platform_subscriptions SET status='active', starts_at='2000-01-01', ends_at=NULL
  WHERE organization_id=v_org;
END
$test$;

\echo ADM18_SUBSCRIPTION_WINDOW_PASS