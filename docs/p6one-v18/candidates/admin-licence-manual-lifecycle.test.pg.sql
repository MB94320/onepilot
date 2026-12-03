-- Run inside the reviewed ADM-07, window, assignment and capacity chain.
\ir admin-licence-manual-lifecycle.sql

DO $test$
DECLARE
 v_org constant uuid := 'd3600000-0000-4000-8001-000000000000';
 v_customer constant uuid := 'd3600000-0000-4000-8004-000000000000';
 v_plan constant uuid := '40000000-0000-4000-8000-000000000001';
 v_founder constant uuid := '20000000-0000-4000-8000-000000000001';
 v_member constant uuid := '20000000-0000-4000-8000-000000000002';
 v_session constant uuid := '30000000-0000-4000-8000-000000000001';
 v_end constant timestamptz := statement_timestamp()+interval '10 days';
 v_initial uuid;
 v_extended uuid;
 v_suspended uuid;
 v_reactivated uuid;
 v_revoked uuid;
 v_provider uuid;
BEGIN
 INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES(v_org,v_member,'member','active',statement_timestamp()-interval '1 day');
 SET LOCAL ROLE authenticated;
 v_initial := (public.assign_platform_subscription(v_org,v_plan,'manual','trialing',NULL,NULL,v_end,
               'Fixture attribution pilote cycle')->>'subscription_id')::uuid;
 v_extended := (public.p6_admin_manual_subscription_transition(v_org,v_initial,'extend',v_end+interval '2 days',
               'Fixture prolongation pilote')->>'subscription_id')::uuid;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_org,v_initial,'suspend',NULL,'Fixture ancienne révision');
   RAISE EXCEPTION 'ADM18 accepted a stale revision';
 EXCEPTION WHEN serialization_failure THEN
   IF SQLERRM <> 'MANUAL_LICENCE_STALE' THEN RAISE; END IF;
 END;
 IF NOT (v_extended=ANY(public.p6_admin_manual_subscription_lifecycle_targets()))
    OR v_initial=ANY(public.p6_admin_manual_subscription_lifecycle_targets())
 THEN RAISE EXCEPTION 'ADM18 targets accepted a stale revision'; END IF;
 PERFORM set_config('fixture.aal','aal1',true);
 IF cardinality(public.p6_admin_manual_subscription_lifecycle_targets()) <> 0
 THEN RAISE EXCEPTION 'ADM18 lifecycle targets leaked under AAL1'; END IF;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_org,v_extended,'suspend',NULL,'Fixture assurance faible');
   RAISE EXCEPTION 'ADM18 lifecycle allowed AAL1';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_customer,v_extended,'suspend',NULL,'Fixture hors organisations');
   RAISE EXCEPTION 'ADM18 lifecycle escaped DEMO scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.uid',v_member::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF NOT public.p6one_authorize(v_org,'finance','READ')
    OR NOT p6one_commercial.feature_entitled(v_org,'module.finance')
 THEN RAISE EXCEPTION 'ADM18 eligible extension lost effective read'; END IF;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_org,v_extended,'suspend',NULL,'Fixture acteur standard');
   RAISE EXCEPTION 'ADM18 ordinary actor suspended a contract';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 v_suspended := (public.p6_admin_manual_subscription_transition(v_org,v_extended,'suspend',NULL,
                'Fixture suspension pilote')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',v_member::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF public.p6one_authorize(v_org,'finance','READ')
    OR p6one_commercial.feature_entitled(v_org,'module.finance')
 THEN RAISE EXCEPTION 'ADM18 suspended licence left read active'; END IF;

 RESET ROLE;
 INSERT INTO public.admin_user_invitations
 SELECT v_org,'manual-lifecycle-'||n||'@example.invalid','pending',NULL,v_end,NULL FROM generate_series(1,9) n;
 SET LOCAL ROLE authenticated;
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_org,v_suspended,'reactivate',NULL,'Fixture surallocation réactivation');
   RAISE EXCEPTION 'ADM18 lifecycle ignored reserved seats';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF;
 END;
 RESET ROLE;
 IF (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_org) <> 3
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_suspended AND is_current AND status='suspended')
 THEN RAISE EXCEPTION 'ADM18 rejected reactivation changed the contract'; END IF;
 UPDATE public.admin_user_invitations SET revoked_at=statement_timestamp()
 WHERE organization_id=v_org AND email='manual-lifecycle-9@example.invalid';
 -- Simulate time passing without changing the historical contract permanently.
 UPDATE public.platform_subscriptions SET starts_at=statement_timestamp()-interval '2 days',
   ends_at=statement_timestamp()-interval '1 second' WHERE id=v_suspended;
 SET LOCAL ROLE authenticated;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_org,v_suspended,'reactivate',NULL,'Fixture échéance suspendue');
   RAISE EXCEPTION 'ADM18 reactivated an expired licence';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'MANUAL_LICENCE_STATE_INVALID' THEN RAISE; END IF;
 END;
 RESET ROLE;
 UPDATE public.platform_subscriptions SET starts_at=statement_timestamp(),ends_at=v_end+interval '2 days'
 WHERE id=v_suspended;
 SET LOCAL ROLE authenticated;
 v_reactivated := (public.p6_admin_manual_subscription_transition(v_org,v_suspended,'reactivate',NULL,
                  'Fixture réactivation pilote')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',v_member::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF NOT public.p6one_authorize(v_org,'finance','READ')
    OR NOT p6one_commercial.feature_entitled(v_org,'module.finance')
 THEN RAISE EXCEPTION 'ADM18 reactivated licence did not restore existing policy'; END IF;

 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 v_revoked := (public.p6_admin_manual_subscription_transition(v_org,v_reactivated,'revoke',NULL,
              'Fixture révocation pilote')->>'subscription_id')::uuid;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_org,v_revoked,'reactivate',NULL,'Fixture révocation définitive');
   RAISE EXCEPTION 'ADM18 revived a revoked licence';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'MANUAL_LICENCE_STATE_INVALID' THEN RAISE; END IF;
 END;
 PERFORM set_config('fixture.uid',v_member::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF public.p6one_authorize(v_org,'finance','READ')
    OR p6one_commercial.feature_entitled(v_org,'module.finance')
 THEN RAISE EXCEPTION 'ADM18 revoked licence left read active'; END IF;
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);

 RESET ROLE;
 SELECT id INTO STRICT v_provider FROM public.platform_subscriptions
 WHERE organization_id='d3600000-0000-4000-8002-000000000000' AND is_current;
 UPDATE public.platform_subscriptions SET source='stripe_future',billing_cycle='monthly' WHERE id=v_provider;
 SET LOCAL ROLE authenticated;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition('d3600000-0000-4000-8002-000000000000',
     v_provider,'revoke',NULL,'Fixture fournisseur protégé');
   RAISE EXCEPTION 'ADM18 lifecycle changed provider subscription';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RESET ROLE;
 UPDATE public.platform_subscriptions SET source='manual_admin',billing_cycle='manual' WHERE id=v_provider;
 IF (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id=v_org) <> 5
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_org) <> 5
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_revoked AND is_current AND status='cancelled')
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions
      WHERE id=v_reactivated AND NOT is_current AND status='trialing' AND ends_at=v_end+interval '2 days')
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE resource_id=v_reactivated AND session_id=v_session
      AND action_key='subscription_manual_reactivate' AND metadata->>'previous_subscription_id'=v_suspended::text
      AND metadata->>'seats_used'='2' AND metadata->>'seats_reserved'='8')
    OR EXISTS (SELECT FROM unnest(ARRAY['anon','service_role']) r WHERE has_function_privilege(
      r,'public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)','EXECUTE')
      OR has_function_privilege(r,'public.p6_admin_manual_subscription_lifecycle_targets()','EXECUTE'))
 THEN RAISE EXCEPTION 'ADM18 lifecycle state history, audit or ACL invalid'; END IF;
END
$test$;

\ir admin-licence-manual-lifecycle-rollback.sql

DO $test$
BEGIN
 IF to_regprocedure('public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_manual_subscription_lifecycle_targets()') IS NOT NULL
    OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8001-000000000000') <> 5
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id='d3600000-0000-4000-8001-000000000000') <> 5
 THEN RAISE EXCEPTION 'ADM18 lifecycle rollback altered history'; END IF;
END
$test$;

\echo ADM18_MANUAL_LIFECYCLE_PASS
