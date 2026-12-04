-- Run inside the approved existing-plan / custom-offer licence fixture.
RESET ROLE;
ALTER TABLE public.platform_subscriptions ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.platform_subscriptions TO authenticated;
INSERT INTO public.canonical_role_permissions VALUES ('tenant_owner','projects','READ') ON CONFLICT DO NOTHING;
\ir admin-licence-manual-permanent-offer.sql
SELECT public.assert_case(
 has_function_privilege('authenticated','public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)','EXECUTE') AND
 NOT has_function_privilege('anon','public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)','EXECUTE') AND
 NOT has_function_privilege('service_role','public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)','EXECUTE') AND
 NOT has_function_privilege('authenticated','p6one_verified_tenant_admin.assign_manual_licence(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)','EXECUTE') AND
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.platform_subscriptions'::regclass),'canonical assignment and row-security boundary retained');

DO $test$
DECLARE
 founder constant uuid:='20000000-0000-4000-8000-000000000001';
 owner_user constant uuid:='20000000-0000-4000-8000-000000000002';
 founder_session constant uuid:='30000000-0000-4000-8000-000000000001';
 owner_session constant uuid:='30000000-0000-4000-8000-000000000002';
 company constant uuid:='d3600000-0000-4000-8010-000000000007';
 provider_company constant uuid:='d3600000-0000-4000-8010-000000000008';
 foreign_tenant constant uuid:='d3600000-0000-4000-8004-000000000000';
 legacy_tenant constant uuid:='d3600000-0000-4000-8010-000000000009';
 plan constant uuid:='40000000-0000-4000-8000-000000000018';
 too_small constant uuid:='40000000-0000-4000-8000-000000000017';
 custom_plan uuid;
 legacy uuid;
 provider uuid;
 assigned uuid;
 suspended uuid;
 reactivated uuid;
 revoked uuid;
 recorded jsonb;
 affected bigint;
BEGIN
 SELECT s.plan_version_id INTO STRICT custom_plan FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
 JOIN public.platform_plans p ON p.id=v.plan_id
 WHERE s.organization_id='d3600000-0000-4000-8010-000000000005' AND s.is_current AND p.code LIKE 'qa-manual-pilot-%';
 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true),
  set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true),set_config('fixture.aal','aal2',true);
 SET LOCAL ROLE authenticated;
 PERFORM public.p6_admin_create_organization(company,'Fixture Permanent Offer','qa-permanent-offer',owner_user,'Create company for permanent offer');
 PERFORM public.p6_admin_create_organization(provider_company,'Fixture Stripe Protection','qa-permanent-stripe',owner_user,'Create company for Stripe protection');
 PERFORM public.p6_admin_create_organization(legacy_tenant,'Fixture Historical Licence','qa-permanent-legacy',owner_user,'Create company for legacy protection');
 RESET ROLE;
 INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,source,billing_cycle,status,starts_at,is_current,reason,created_by)
 VALUES(legacy_tenant,plan,'manual_admin','manual','active',statement_timestamp()-interval '10 days',true,'Historical test contract',founder)
 RETURNING id INTO legacy;
 INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,source,billing_cycle,status,starts_at,is_current,reason,created_by)
 VALUES(provider_company,plan,'stripe','monthly','active',statement_timestamp(),true,'Synthetic provider contract',founder)
 RETURNING id INTO provider;
 INSERT INTO public.admin_user_invitations VALUES(company,'permanent-seats@example.invalid','sent',NULL,statement_timestamp()+interval '1 day',NULL);
 SET LOCAL ROLE authenticated;
 IF NOT company=ANY(public.p6_admin_manual_subscription_targets(true)) OR provider_company=ANY(public.p6_admin_manual_subscription_targets(true))
  OR legacy_tenant=ANY(public.p6_admin_manual_subscription_targets(true))
  OR legacy=ANY(public.p6_admin_manual_subscription_lifecycle_targets())
 THEN RAISE EXCEPTION 'Never advertise protected plans or historical null dates'; END IF;
 BEGIN
  PERFORM public.assign_platform_subscription(provider_company,plan,'manual','active',NULL,NULL,NULL,'Do not replace a provider contract',true,provider);
  RAISE EXCEPTION 'Provider unexpectedly replaced';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'PROVIDER_SUBSCRIPTION_PROTECTED' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.p6_admin_manual_subscription_transition(legacy_tenant,legacy,'suspend',NULL,'Historical undated contract remains protected');
  RAISE EXCEPTION 'Historical licence unexpectedly suspended';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'MANUAL_LICENCE_STATE_INVALID' THEN RAISE; END IF; END;
 FOREACH recorded IN ARRAY ARRAY[
  jsonb_build_object('organization',company,'status','trialing','plan',plan,'flag',true,'code','MANUAL_LICENCE_WINDOW_INVALID'),
  jsonb_build_object('organization',company,'status','active','plan',plan,'flag',false,'code','MANUAL_LICENCE_WINDOW_INVALID'),
  jsonb_build_object('organization',company,'status','active','plan',custom_plan,'flag',true,'code','CUSTOM_LICENCE_INVALID'),
  jsonb_build_object('organization',company,'status','active','plan',too_small,'flag',true,'code','SEAT_LIMIT_EXCEEDED')
 ] LOOP
  BEGIN
   PERFORM public.assign_platform_subscription((recorded->>'organization')::uuid,(recorded->>'plan')::uuid,'manual',
    recorded->>'status',NULL,NULL,NULL,'Fixture incompatible permanent offer',(recorded->>'flag')::boolean,NULL);
   RAISE EXCEPTION 'Incompatible permanent licence was recorded: %',recorded;
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM IS DISTINCT FROM recorded->>'code' THEN RAISE; END IF; END;
 END LOOP;
 BEGIN
  PERFORM public.assign_platform_subscription(company,plan,'manual','active',NULL,NULL,NULL,'Legacy command needs an expiry');
  RAISE EXCEPTION 'No explicit duration selection required by the legacy command';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'MANUAL_LICENCE_WINDOW_INVALID' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.assign_platform_subscription(company,plan,'manual','active',NULL,NULL,NULL,'Fixture owner AAL1 is ineligible',true,NULL);
  RAISE EXCEPTION 'AAL1 assigned a commercial licence';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.assign_platform_subscription(foreign_tenant,plan,'manual','active',NULL,NULL,NULL,'Fixture other company not authorized',true,NULL);
  RAISE EXCEPTION 'Licence crossed tenants';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 recorded:=public.assign_platform_subscription(company,plan,'manual','active',NULL,NULL,NULL,'Fixture explicitly permanent gift licence',true,NULL);
 assigned:=(recorded->>'subscription_id')::uuid;
 IF recorded->>'manual_offer_duration' IS DISTINCT FROM 'permanent' OR recorded->'ends_at' IS DISTINCT FROM 'null'::jsonb
    OR recorded->>'plan_version_id' IS DISTINCT FROM plan::text
    OR (public.assign_platform_subscription(company,plan,'manual','active',NULL,NULL,NULL,'Fixture explicitly permanent gift licence',true,NULL)->>'subscription_id')::uuid<>assigned
    OR NOT assigned=ANY(public.p6_admin_manual_subscription_lifecycle_targets())
 THEN RAISE EXCEPTION 'Permanent offer did not persist or replay with the same identity'; END IF;
 BEGIN
  PERFORM public.assign_platform_subscription(company,plan,'manual','active',NULL,NULL,NULL,'Fixture stale preceding contract rejected',true,NULL);
  RAISE EXCEPTION 'A stale offer overwrote an authenticated revision';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.p6_admin_manual_subscription_transition(company,assigned,'extend',statement_timestamp()+interval '10 days','Indefinite offers cannot be extended');
  RAISE EXCEPTION 'Permanent offer accepted an expiry under extension';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 UPDATE public.platform_subscriptions SET manual_offer_permanent=true WHERE id=legacy;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'The caller forged a permanent licence marker'; END IF;
 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF NOT public.p6one_authorize(company,'projects','READ') THEN RAISE EXCEPTION 'Owner cannot use the permanent project licence'; END IF;
 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true);
 suspended:=(public.p6_admin_manual_subscription_transition(company,assigned,'suspend',NULL,'Fixture suspend permanent gift licence')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF public.p6one_authorize(company,'projects','READ') THEN RAISE EXCEPTION 'Suspension leaves the licence active'; END IF;
 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true);
 reactivated:=(public.p6_admin_manual_subscription_transition(company,suspended,'reactivate',NULL,'Fixture reactivate permanent licence')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF NOT public.p6one_authorize(company,'projects','READ') THEN RAISE EXCEPTION 'Reactivation failed to restore entitlement'; END IF;
 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true);
 revoked:=(public.p6_admin_manual_subscription_transition(company,reactivated,'revoke',NULL,'Fixture revoke permanent gift licence')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF public.p6one_authorize(company,'projects','READ') THEN RAISE EXCEPTION 'Revocation leaves the licence active'; END IF;
 RESET ROLE;
 IF (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id=company AND manual_offer_permanent)<>4
   OR NOT EXISTS(SELECT FROM public.platform_subscriptions WHERE id=revoked AND is_current AND status='cancelled' AND ends_at IS NOT NULL)
   OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=company AND resource_type='platform_subscription'
     AND metadata->>'manual_offer_duration'='permanent' AND metadata->>'manual_offer_kind'='offered')<>4
   OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=provider AND is_current AND source='stripe' AND NOT manual_offer_permanent)
   OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=legacy AND is_current AND ends_at IS NULL AND NOT manual_offer_permanent)
 THEN RAISE EXCEPTION 'Permanent contract history or protected subscriptions drifted'; END IF;
END
$test$;

\ir admin-licence-manual-permanent-offer-rollback.sql
SELECT public.assert_case(
 to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)') IS NULL
 AND (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8010-000000000007' AND manual_offer_permanent)=4
 AND (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id='d3600000-0000-4000-8010-000000000007'
   AND resource_type='platform_subscription' AND metadata->>'manual_offer_duration'='permanent')=4,
 'rollback leaves the offer and its immutable audit history');
\echo ADM18_MANUAL_PERMANENT_OFFER_ISOLATED_PASS
