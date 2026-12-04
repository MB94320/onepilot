-- The synthetic-company chain has already installed canonical manual assignment, capacity and lifecycle.
ALTER TABLE public.platform_plans ALTER COLUMN id SET DEFAULT gen_random_uuid(),
 ADD COLUMN name text, ADD COLUMN is_public boolean NOT NULL DEFAULT true,
 ADD COLUMN is_qa_only boolean NOT NULL DEFAULT false, ADD COLUMN self_service_enabled boolean NOT NULL DEFAULT true,
 ADD COLUMN quote_only boolean NOT NULL DEFAULT false, ADD COLUMN created_by uuid;
ALTER TABLE public.platform_plan_versions ALTER COLUMN id SET DEFAULT gen_random_uuid(),
 ADD COLUMN currency text, ADD COLUMN price_monthly numeric, ADD COLUMN price_annual numeric,
 ADD COLUMN trial_days integer, ADD COLUMN entitlements jsonb, ADD COLUMN created_by uuid;

INSERT INTO public.canonical_module_registry(module_key,active) VALUES ('quality',true) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_entitlement_registry(module_key,entitlement_key)
SELECT module_key,'module.'||module_key FROM public.canonical_module_registry m
WHERE module_key IN ('projects','quality') AND NOT EXISTS (
 SELECT FROM public.canonical_entitlement_registry e WHERE e.entitlement_key='module.'||m.module_key
);

\ir admin-licence-custom-offers.sql

DO $test$
DECLARE
 v_company constant uuid := 'd3600000-0000-4000-8010-000000000003';
 v_owner constant uuid := '20000000-0000-4000-8000-000000000002';
 v_founder constant uuid := '20000000-0000-4000-8000-000000000001';
 v_session constant uuid := '30000000-0000-4000-8000-000000000001';
 v_end constant timestamptz := statement_timestamp()+interval '10 days';
 v_response jsonb;
 v_pilot uuid;
 v_pilot_plan uuid;
 v_offered uuid;
 v_partner uuid;
 v_extended uuid;
 v_suspended uuid;
 v_reactivated uuid;
 v_revoked uuid;
 v_count integer;
BEGIN
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 PERFORM set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true);
 PERFORM set_config('fixture.aal','aal2',true);
 SET LOCAL ROLE authenticated;
 PERFORM public.p6_admin_create_organization(v_company,'Fixture Partial Licence','qa-partial-licence',v_owner,'Fixture création licence partielle');
 v_response:=public.p6_admin_custom_manual_licence_options(v_company);
 IF v_response->>'organization_id' IS DISTINCT FROM v_company::text
    OR NOT coalesce((v_response->'modules') ? 'projects',false)
 THEN RAISE EXCEPTION 'ADM18 custom licence options are incomplete'; END IF;

 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6_admin_assign_custom_manual_licence(v_company,NULL,'pilot',ARRAY['projects'],2,NULL,v_end,'Fixture MFA custom licence');
  RAISE EXCEPTION 'ADM18 custom licence accepted AAL1';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.p6_admin_assign_custom_manual_licence(v_company,NULL,'pilot',ARRAY['projects','unknown'],2,NULL,v_end,'Fixture unknown module scope');
  RAISE EXCEPTION 'ADM18 custom licence accepted unknown modules';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM <> 'CUSTOM_LICENCE_MODULES_INVALID' THEN RAISE; END IF;
 END;

 v_response:=public.p6_admin_assign_custom_manual_licence(v_company,NULL,'pilot',ARRAY['projects'],2,NULL,v_end,'Fixture custom pilot licence');
 v_pilot:=(v_response->>'subscription_id')::uuid;
 v_pilot_plan:=(v_response->>'plan_version_id')::uuid;
 IF v_response->>'status' IS DISTINCT FROM 'trialing' OR v_response->>'kind' IS DISTINCT FROM 'pilot'
    OR v_response->'modules' IS DISTINCT FROM '["projects"]'::jsonb
 THEN RAISE EXCEPTION 'ADM18 custom pilot receipt invalid'; END IF;
 IF public.p6_admin_assign_custom_manual_licence(v_company,v_pilot,'pilot',ARRAY['projects'],2,NULL,v_end,
    'Fixture custom pilot licence')->>'subscription_id' IS DISTINCT FROM v_pilot::text
 THEN RAISE EXCEPTION 'ADM18 same canonical offer was not reused'; END IF;
 BEGIN
  PERFORM public.p6_admin_assign_custom_manual_licence(v_company,NULL,'partner',ARRAY['projects'],2,NULL,v_end,'Fixture stale replacement');
  RAISE EXCEPTION 'ADM18 custom licence allowed stale replacement';
 EXCEPTION WHEN serialization_failure THEN
  IF SQLERRM <> 'MANUAL_LICENCE_CHANGED' THEN RAISE; END IF;
 END;

 BEGIN
  PERFORM public.assign_platform_subscription(v_company,v_pilot_plan,'manual','active',NULL,NULL,v_end,
   'Fixture unsupported pilot status through canonical assignment');
  RAISE EXCEPTION 'ADM18 custom pilot was converted by a direct assignment';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM <> 'CUSTOM_LICENCE_INVALID' THEN RAISE; END IF;
 END;

 v_offered:=(public.p6_admin_assign_custom_manual_licence(v_company,v_pilot,'offered',ARRAY['projects'],2,NULL,v_end,
   'Fixture custom partial offer')->>'subscription_id')::uuid;
 v_response:=public.p6_admin_assign_custom_manual_licence(v_company,v_offered,'partner',ARRAY['projects','quality'],2,NULL,v_end,
   'Fixture custom partner licence');
 v_partner:=(v_response->>'subscription_id')::uuid;
 IF v_response->>'status' IS DISTINCT FROM 'active' OR v_response->>'kind' IS DISTINCT FROM 'partner'
 THEN RAISE EXCEPTION 'ADM18 custom partner receipt invalid'; END IF;

 PERFORM set_config('fixture.uid',v_owner::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF public.current_organization_role(v_company) IS DISTINCT FROM 'tenant_owner'
    OR NOT p6one_commercial.feature_entitled(v_company,'module.projects')
    OR NOT p6one_commercial.feature_entitled(v_company,'module.quality')
    OR p6one_commercial.feature_entitled(v_company,'module.finance')
    OR p6one_commercial.feature_entitled(v_company,'feature.quality_advanced')
 THEN RAISE EXCEPTION 'ADM18 custom partner expanded or lost canonical features'; END IF;
 BEGIN
  PERFORM public.p6_admin_custom_manual_licence_options(v_company);
  RAISE EXCEPTION 'ADM18 tenant owner accessed Founder custom licence commands';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 v_extended:=(public.p6_admin_manual_subscription_transition(v_company,v_partner,'extend',v_end+interval '2 days',
   'Fixture custom partner extension')->>'subscription_id')::uuid;
 v_suspended:=(public.p6_admin_manual_subscription_transition(v_company,v_extended,'suspend',NULL,
   'Fixture custom partner suspension')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',v_owner::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF p6one_commercial.feature_entitled(v_company,'module.projects')
 THEN RAISE EXCEPTION 'ADM18 suspended partner kept its plan access'; END IF;
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 v_reactivated:=(public.p6_admin_manual_subscription_transition(v_company,v_suspended,'reactivate',NULL,
   'Fixture custom partner reactivation')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',v_owner::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF NOT p6one_commercial.feature_entitled(v_company,'module.projects')
 THEN RAISE EXCEPTION 'ADM18 reactivated partner did not recover its plan access'; END IF;
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 v_revoked:=(public.p6_admin_manual_subscription_transition(v_company,v_reactivated,'revoke',NULL,
   'Fixture custom partner revocation')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',v_owner::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF p6one_commercial.feature_entitled(v_company,'module.projects')
 THEN RAISE EXCEPTION 'ADM18 revoked partner kept its plan access'; END IF;
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 RESET ROLE;
 SELECT count(*) INTO v_count FROM public.platform_subscriptions WHERE organization_id=v_company;
 IF v_count<>7 OR NOT EXISTS(
  SELECT FROM public.platform_subscriptions WHERE id=v_revoked AND is_current AND status='cancelled'
 ) OR NOT EXISTS(
  SELECT FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
  JOIN public.platform_plans p ON p.id=v.plan_id
  WHERE s.id=v_extended AND s.organization_id=v_company AND NOT s.is_current AND s.billing_cycle='manual'
    AND s.status='active' AND s.renews_at IS NULL AND s.ends_at=v_end+interval '2 days'
    AND p.code LIKE 'qa-manual-partner-%' AND p.is_qa_only AND NOT p.is_public AND NOT p.self_service_enabled
    AND v.version=3 AND v.price_monthly IS NULL AND v.price_annual IS NULL
 ) OR (SELECT count(*) FROM public.authorization_audit_logs
       WHERE organization_id=v_company AND resource_type='platform_subscription')<>7
 THEN RAISE EXCEPTION 'ADM18 custom offer history or audit incomplete'; END IF;
END
$test$;

\ir admin-licence-custom-offers-rollback.sql

DO $test$
BEGIN
 IF to_regnamespace('p6one_admin_custom_licence') IS NOT NULL
 OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8010-000000000003')<>7
 THEN RAISE EXCEPTION 'ADM18 custom offer rollback changed the contract history'; END IF;
END
$test$;
\echo ADM18_CUSTOM_OFFERS_PASS
