-- Run inside the approved existing-plan / permanent-offer licence fixture.
\ir admin-licence-company-provenance-guard.fixture.sql
\ir admin-licence-company-provenance.sql

DO $test$
DECLARE
 founder constant uuid:='20000000-0000-4000-8000-000000000001';
 owner_user constant uuid:='20000000-0000-4000-8000-000000000002';
 company constant uuid:='d3600000-0000-4000-8010-000000000010';
 foreign_mark constant uuid:='d3600000-0000-4000-8010-000000000011';
 provider_company constant uuid:='d3600000-0000-4000-8010-000000000008';
 plan constant uuid:='40000000-0000-4000-8000-000000000018';
 subscription uuid;
BEGIN
 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session','30000000-0000-4000-8000-000000000001',true),
  set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true),set_config('fixture.aal','aal2',true);
 SET LOCAL ROLE authenticated;
 PERFORM public.p6_admin_create_organization(company,'Fixture marked company','qa-licence-provenance',owner_user,'Create marked synthetic company');
 PERFORM public.p6_admin_create_organization(foreign_mark,'Fixture wrong project','qa-licence-foreign-mark',owner_user,'Create negative test company');
 RESET ROLE;
 -- Reproduce the current canonical creation event in an older licence fixture.
 UPDATE public.authorization_audit_logs SET metadata=metadata||jsonb_build_object('provisioning_scope','synthetic_demo','project_ref',
  CASE WHEN organization_id=company THEN 'rstazhtzkfftspusooqc' ELSE 'foreign-fixture' END)
 WHERE organization_id IN (company,foreign_mark) AND action_key='organization_created';
 UPDATE public.organizations SET slug='synthetic-licence-client' WHERE id=company;
 SET LOCAL ROLE authenticated;
 IF NOT company=ANY(public.p6_admin_manual_subscription_targets())
 OR NOT company=ANY(public.p6_admin_manual_subscription_targets(true))
 OR foreign_mark=ANY(public.p6_admin_manual_subscription_targets())
 OR provider_company=ANY(public.p6_admin_manual_subscription_targets(true))
 THEN RAISE EXCEPTION 'ADM_LICENCE_COMPANY_PROVENANCE_TARGETS'; END IF;

 PERFORM set_config('fixture.aal','aal1',true);
 IF company=ANY(public.p6_admin_manual_subscription_targets()) THEN RAISE EXCEPTION 'AAL1 listed the governed company'; END IF;
 PERFORM set_config('fixture.aal','aal2',true),set_config('fixture.iss','https://unrelated.supabase.co/auth/v1',true);
 IF company=ANY(public.p6_admin_manual_subscription_targets()) THEN RAISE EXCEPTION 'Another environment listed the governed company'; END IF;
 PERFORM set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true);
 RESET ROLE;
 UPDATE public.organization_members SET suspended_at=statement_timestamp() WHERE organization_id=company AND user_id=owner_user;
 SET LOCAL ROLE authenticated;
 IF company=ANY(public.p6_admin_manual_subscription_targets()) THEN RAISE EXCEPTION 'Suspended ownership remained eligible'; END IF;
 RESET ROLE;
 UPDATE public.organization_members SET suspended_at=NULL WHERE organization_id=company AND user_id=owner_user;

 SET LOCAL ROLE authenticated;
 subscription:=(public.assign_platform_subscription(company,plan,'manual','active',NULL,NULL,NULL,
   'Fixture proven company permanent licence',true,NULL)->>'subscription_id')::uuid;
 IF subscription IS NULL OR NOT subscription=ANY(public.p6_admin_manual_subscription_lifecycle_targets())
 THEN RAISE EXCEPTION 'The qualified company did not receive the existing administration workflow'; END IF;
 subscription:=(public.p6_admin_manual_subscription_transition(company,subscription,'revoke',NULL,'Fixture revoke proven company licence')->>'subscription_id')::uuid;
 IF subscription IS NULL OR subscription=ANY(public.p6_admin_manual_subscription_lifecycle_targets())
 THEN RAISE EXCEPTION 'The governed licence could not be revoked'; END IF;
 RESET ROLE;
 IF NOT EXISTS(SELECT FROM public.authorization_audit_logs WHERE organization_id=company AND resource_id=subscription AND resource_type='platform_subscription')
 THEN RAISE EXCEPTION 'The existing licence audit is missing'; END IF;
END
$test$;

\ir admin-licence-company-provenance-rollback.sql
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8010-000000000010'
    AND is_current AND status='cancelled')
 THEN RAISE EXCEPTION 'Rollback changed the licence history'; END IF;
END $$;
\echo ADM_LICENCE_COMPANY_PROVENANCE_PASS
