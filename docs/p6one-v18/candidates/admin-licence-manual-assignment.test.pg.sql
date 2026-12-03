-- Invoked by the subscription window fixture with both canonical date filters active.
CREATE TABLE public.platform_plans(id uuid PRIMARY KEY, code text, status text);
ALTER TABLE public.platform_plan_versions
  ADD COLUMN plan_id uuid REFERENCES public.platform_plans(id),
  ADD COLUMN included_seats integer,
  ADD COLUMN effective_from timestamptz NOT NULL DEFAULT '2000-01-01',
  ADD COLUMN effective_to timestamptz;
ALTER TABLE public.platform_subscriptions
  ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ADD COLUMN billing_cycle text NOT NULL DEFAULT 'manual',
  ADD COLUMN source text NOT NULL DEFAULT 'manual_admin',
  ADD COLUMN renews_at timestamptz,
  ADD COLUMN reason text NOT NULL DEFAULT 'Fixture abonnement antérieur',
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_at timestamptz DEFAULT statement_timestamp();
CREATE UNIQUE INDEX platform_subscriptions_one_current_per_org
  ON public.platform_subscriptions(organization_id) WHERE is_current;
CREATE TABLE public.authorization_audit_logs(
  user_id uuid, organization_id uuid, module_key text, action_key text, resource_type text,
  resource_id uuid, decision text, decision_source text, reason text, session_id uuid, metadata jsonb);
INSERT INTO public.platform_plans VALUES ('41000000-0000-4000-8000-000000000001','fixture','active');
UPDATE public.platform_plan_versions SET plan_id='41000000-0000-4000-8000-000000000001',included_seats=10;

\ir admin-licence-manual-assignment.sql

DO $test$
DECLARE
 v_org constant uuid := 'd3600000-0000-4000-8002-000000000000';
 v_other constant uuid := 'd3600000-0000-4000-8004-000000000000';
 v_plan constant uuid := '40000000-0000-4000-8000-000000000001';
 v_session constant uuid := '30000000-0000-4000-8000-000000000001';
 v_end constant timestamptz := statement_timestamp()+interval '10 days';
 v_previous uuid;
 v_pilot uuid;
 v_offer uuid;
 v_response jsonb;
BEGIN
 SELECT id INTO STRICT v_previous FROM public.platform_subscriptions WHERE organization_id=v_org AND is_current;
 SET LOCAL ROLE authenticated;
 IF NOT (v_org=ANY(public.p6_admin_manual_subscription_targets()))
    OR v_other=ANY(public.p6_admin_manual_subscription_targets())
 THEN RAISE EXCEPTION 'ADM18 assignment target is not tenant scoped'; END IF;
 v_response := public.assign_platform_subscription(v_org,v_plan,'manual','trialing',NULL,NULL,v_end,'Recette de licence pilote');
 v_pilot := (v_response->>'subscription_id')::uuid;
 IF v_pilot IS NULL OR v_response->>'status' <> 'trialing' OR (v_response->>'seats_limit')::integer <> 10
    OR (public.assign_platform_subscription(v_org,v_plan,'manual','trialing',NULL,NULL,v_end,'Recette de licence pilote')->>'subscription_id')::uuid
           IS DISTINCT FROM v_pilot THEN RAISE EXCEPTION 'ADM18 pilot contract / retry'; END IF;
 v_response := public.assign_platform_subscription(v_org,v_plan,'manual','active',NULL,NULL,v_end,'Recette de licence offerte');
 v_offer := (v_response->>'subscription_id')::uuid;
 IF v_offer IS NULL OR v_offer=v_pilot OR v_response->>'status' <> 'active'
 THEN RAISE EXCEPTION 'ADM18 offered contract'; END IF;
 RESET ROLE;

 IF (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_org AND action_key='subscription_assigned') <> 2
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE resource_id=v_pilot AND session_id=v_session
                    AND metadata->>'previous_subscription_id'=v_previous::text)
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE resource_id=v_offer AND session_id=v_session
                    AND metadata->>'previous_subscription_id'=v_pilot::text)
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_previous AND NOT is_current)
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_offer AND is_current AND source='manual_admin' AND ends_at=v_end)
 THEN RAISE EXCEPTION 'ADM18 historical version or audit invalid'; END IF;

 SET LOCAL ROLE authenticated;
 BEGIN
   PERFORM public.assign_platform_subscription(v_other,v_plan,'manual','active',NULL,NULL,v_end,'Recette hors organisations');
   RAISE EXCEPTION 'ADM18 assigned outside DEMO scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.assign_platform_subscription(v_org,v_plan,'monthly','active',NULL,NULL,v_end,'Recette de cycle historique');
   RAISE EXCEPTION 'ADM18 accepted a charged cycle';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.assign_platform_subscription(v_org,v_plan,'manual','trialing',NULL,NULL,NULL,'Recette sans fin');
   RAISE EXCEPTION 'ADM18 accepted a licence without an end';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.assign_platform_subscription(v_org,v_plan,'manual','active',v_end,NULL,v_end+interval '1 day','Recette future non planifiée');
   RAISE EXCEPTION 'ADM18 allowed a future licence gap';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.aal','aal1',true);
 IF cardinality(public.p6_admin_manual_subscription_targets()) <> 0
 THEN RAISE EXCEPTION 'ADM18 targets returned under AAL1'; END IF;
 BEGIN
   PERFORM public.assign_platform_subscription(v_org,v_plan,'manual','active',NULL,NULL,v_end,'Recette de session faible');
   RAISE EXCEPTION 'ADM18 accepted AAL1';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000002',true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF NOT public.p6one_authorize(v_org,'finance','READ')
    OR NOT p6one_commercial.feature_entitled(v_org,'module.finance')
 THEN RAISE EXCEPTION 'ADM18 granted licence did not activate existing entitlements'; END IF;
 BEGIN
   IF cardinality(public.p6_admin_manual_subscription_targets()) <> 0
   THEN RAISE EXCEPTION 'ADM18 ordinary actor obtained assignment targets'; END IF;
   PERFORM public.assign_platform_subscription(v_org,v_plan,'manual','active',NULL,NULL,v_end,'Recette de compte standard');
   RAISE EXCEPTION 'ADM18 ordinary actor could assign';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RESET ROLE;

 PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('fixture.session',v_session::text,true);
 UPDATE public.platform_subscriptions SET source='stripe_future',billing_cycle='monthly' WHERE id=v_offer;
 SET LOCAL ROLE authenticated;
 BEGIN
   IF v_org=ANY(public.p6_admin_manual_subscription_targets())
   THEN RAISE EXCEPTION 'ADM18 listed a protected subscription'; END IF;
   PERFORM public.assign_platform_subscription(v_org,v_plan,'manual','active',NULL,NULL,v_end,'Recette de protection provider');
   RAISE EXCEPTION 'ADM18 replaced provider subscription';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RESET ROLE;
 UPDATE public.platform_subscriptions SET source='manual_admin',billing_cycle='manual' WHERE id=v_offer;

 IF EXISTS (
   SELECT FROM unnest(ARRAY['anon','service_role']) r
   WHERE has_function_privilege(r,'public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)','EXECUTE')
      OR has_function_privilege(r,'public.p6_admin_manual_subscription_targets()','EXECUTE')
 ) THEN RAISE EXCEPTION 'ADM18 assignment execute ACL too wide'; END IF;
END
$test$;

\ir admin-licence-manual-assignment-rollback.sql

DO $test$
DECLARE v_org constant uuid := 'd3600000-0000-4000-8002-000000000000';
BEGIN
 IF to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_manual_subscription_targets()') IS NOT NULL
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_org) <> 2
    OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id=v_org) <> 3
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE organization_id=v_org
                   AND is_current AND reason='Recette de licence offerte')
 THEN RAISE EXCEPTION 'ADM18 assignment rollback lost history'; END IF;
 -- Return to the preceding window-only fixture state.
 UPDATE public.platform_subscriptions SET is_current=false
 WHERE organization_id=v_org AND reason='Recette de licence offerte';
 UPDATE public.platform_subscriptions SET is_current=true
 WHERE organization_id=v_org AND reason='Fixture abonnement antérieur';
END
$test$;

\echo ADM18_MANUAL_ASSIGNMENT_PASS