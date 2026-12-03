-- Insert into LicenceLifecycle after the active manual licence commands are qualified.
ALTER TABLE auth.users ADD COLUMN role text, ADD COLUMN email_confirmed_at timestamptz,
 ADD COLUMN raw_app_meta_data jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.organizations ADD COLUMN name text, ADD COLUMN type text;
CREATE UNIQUE INDEX organizations_slug_key ON public.organizations(slug);
ALTER TABLE public.organization_members ALTER COLUMN starts_at SET DEFAULT statement_timestamp();
ALTER TABLE public.authorization_audit_logs ADD COLUMN target_user_id uuid;
ALTER TABLE public.authorization_audit_logs ENABLE ROW LEVEL SECURITY;
-- Match the hosted ACLs: RLS without policy denies direct writes despite grants.
GRANT INSERT, UPDATE, DELETE ON public.authorization_audit_logs TO anon,authenticated;
DO $rls$
DECLARE affected bigint;
BEGIN
 IF NOT (has_table_privilege('authenticated','public.authorization_audit_logs','INSERT')
     AND has_table_privilege('authenticated','public.authorization_audit_logs','UPDATE')
     AND has_table_privilege('authenticated','public.authorization_audit_logs','DELETE')
     AND has_table_privilege('anon','public.authorization_audit_logs','INSERT')
     AND has_table_privilege('anon','public.authorization_audit_logs','UPDATE')
     AND has_table_privilege('anon','public.authorization_audit_logs','DELETE'))
 THEN RAISE EXCEPTION 'ADM18 fixture does not reflect hosted ACLs'; END IF;
 SET LOCAL ROLE authenticated;
 BEGIN
   INSERT INTO public.authorization_audit_logs(organization_id,action_key,decision,decision_source)
   VALUES('d3600000-0000-4000-8010-000000000002','organization_created','allow','platform_superadmin');
   RAISE EXCEPTION 'ADM18 fixture accepted unauthorised audit insertion';
 EXCEPTION WHEN insufficient_privilege THEN
   IF SQLERRM NOT LIKE '%row-level security%' THEN RAISE; END IF;
 END;
 UPDATE public.authorization_audit_logs SET decision='deny';
 GET DIAGNOSTICS affected = ROW_COUNT;
 IF affected <> 0 THEN RAISE EXCEPTION 'ADM18 fixture accepted unauthorised audit update'; END IF;
 DELETE FROM public.authorization_audit_logs;
 GET DIAGNOSTICS affected = ROW_COUNT;
 IF affected <> 0 THEN RAISE EXCEPTION 'ADM18 fixture accepted unauthorised audit deletion'; END IF;
 RESET ROLE;
END
$rls$;

CREATE TABLE public.profiles(id uuid PRIMARY KEY);
INSERT INTO public.profiles SELECT id FROM auth.users;
UPDATE auth.users SET role='authenticated',email_confirmed_at=statement_timestamp(),
 raw_app_meta_data=jsonb_build_object('p6one_demo360_bootstrap','rstazhtzkfftspusooqc/20000000-0000-4000-8000-000000000002/owner')
 WHERE id='20000000-0000-4000-8000-000000000002';

\ir admin-platform-organization-create.sql
\ir admin-licence-synthetic-company-scope.sql

DO $test$
DECLARE
 v_founder constant uuid := '20000000-0000-4000-8000-000000000001';
 v_owner constant uuid := '20000000-0000-4000-8000-000000000002';
 v_session constant uuid := '30000000-0000-4000-8000-000000000001';
 v_company constant uuid := 'd3600000-0000-4000-8010-000000000001';
 v_impostor constant uuid := 'd3600000-0000-4000-8010-000000000002';
 v_plan constant uuid := '40000000-0000-4000-8000-000000000001';
 v_small constant uuid := '40000000-0000-4000-8000-000000000017';
 v_partial constant uuid := '40000000-0000-4000-8000-000000000018';
 v_end constant timestamptz := statement_timestamp()+interval '10 days';
 v_initial uuid;
 v_extended uuid;
 v_suspended uuid;
 v_reactivated uuid;
 v_revoked uuid;
 v_offered uuid;
BEGIN
 INSERT INTO public.organizations(id,name,slug,type,owner_user_id)
 VALUES(v_impostor,'Unproven fixture','qa-unproven-licence','company',v_owner);
 INSERT INTO public.organization_members(organization_id,user_id,role,status)
 VALUES(v_impostor,v_owner,'owner','active');
 INSERT INTO public.platform_plan_versions(id,version,plan_id,included_seats)
 VALUES(v_small,17,'41000000-0000-4000-8000-000000000001',1),
       (v_partial,18,'41000000-0000-4000-8000-000000000001',2);
 INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key,enabled)
 SELECT version_id,'module.projects',true
 FROM unnest(ARRAY[v_plan,v_partial]) version_id
 WHERE NOT EXISTS (
   SELECT FROM public.canonical_plan_entitlements e
   WHERE e.plan_version_id=version_id AND e.entitlement_key='module.projects'
 );

 SET LOCAL ROLE authenticated;
 PERFORM public.p6_admin_create_organization(v_company,'Fixture Qualifying Company','qa-licence-qualified',v_owner,'Fixture création de licence');
 IF NOT (v_company=ANY(public.p6_admin_manual_subscription_targets()))
    OR v_impostor=ANY(public.p6_admin_manual_subscription_targets())
 THEN RAISE EXCEPTION 'ADM18 signed company scope failed'; END IF;
 BEGIN
   PERFORM public.assign_platform_subscription(v_impostor,v_plan,'manual','active',NULL,NULL,v_end,'Fixture hors preuve initiale');
   RAISE EXCEPTION 'ADM18 gave a licence to a lookalike QA slug';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.iss','https://unrelated.supabase.co/auth/v1',true);
 BEGIN
   IF v_company=ANY(public.p6_admin_manual_subscription_targets())
   THEN RAISE EXCEPTION 'ADM18 published company in another project context'; END IF;
   PERFORM public.assign_platform_subscription(v_company,v_plan,'manual','active',NULL,NULL,v_end,'Fixture hors projet DEMO');
   RAISE EXCEPTION 'ADM18 allowed another project issuer';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true);
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
   PERFORM public.assign_platform_subscription(v_company,v_plan,'manual','active',NULL,NULL,v_end,'Fixture assurance insuffisante');
   RAISE EXCEPTION 'ADM18 allowed another assurance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);

 RESET ROLE;
 INSERT INTO public.admin_user_invitations VALUES(v_company,'reserved-qacompany@example.invalid','pending',NULL,v_end,NULL);
 SET LOCAL ROLE authenticated;
 BEGIN
   PERFORM public.assign_platform_subscription(v_company,v_small,'manual','active',NULL,NULL,v_end,'Fixture quantité insuffisante');
   RAISE EXCEPTION 'ADM18 ignored the new company capacity';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF;
 END;
 RESET ROLE;
 IF EXISTS (SELECT FROM public.platform_subscriptions WHERE organization_id=v_company)
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_company) <> 1
 THEN RAISE EXCEPTION 'ADM18 rejected first assignment wrote data'; END IF;

 SET LOCAL ROLE authenticated;
 v_initial := (public.assign_platform_subscription(v_company,v_plan,'manual','trialing',NULL,NULL,v_end,
               'Fixture attribution pilote société')->>'subscription_id')::uuid;
 IF NOT (v_initial=ANY(public.p6_admin_manual_subscription_lifecycle_targets()))
    OR public.current_organization_role(v_company) IS NOT NULL
 THEN RAISE EXCEPTION 'ADM18 lifecycle scope or Founder membership isolation invalid'; END IF;

 PERFORM set_config('fixture.uid',v_owner::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF public.current_organization_role(v_company) IS DISTINCT FROM 'tenant_owner'
    OR NOT p6one_commercial.feature_entitled(v_company,'module.finance')
    OR NOT p6one_commercial.feature_entitled(v_company,'module.projects')
 THEN RAISE EXCEPTION 'ADM18 assigned entitlement did not reach actual synthetic owner'; END IF;
 BEGIN
   PERFORM public.p6_admin_manual_subscription_transition(v_company,v_initial,'suspend',NULL,'Fixture gestion refusée owner');
   RAISE EXCEPTION 'ADM18 ordinary owner gained platform licence management';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 v_extended := (public.p6_admin_manual_subscription_transition(v_company,v_initial,'extend',v_end+interval '2 days',
                'Fixture prolongation société')->>'subscription_id')::uuid;
 v_suspended := (public.p6_admin_manual_subscription_transition(v_company,v_extended,'suspend',NULL,
                 'Fixture suspension société')->>'subscription_id')::uuid;
 v_reactivated := (public.p6_admin_manual_subscription_transition(v_company,v_suspended,'reactivate',NULL,
                   'Fixture réactivation société')->>'subscription_id')::uuid;
 v_revoked := (public.p6_admin_manual_subscription_transition(v_company,v_reactivated,'revoke',NULL,
               'Fixture révocation société')->>'subscription_id')::uuid;
 IF v_revoked=ANY(public.p6_admin_manual_subscription_lifecycle_targets())
 THEN RAISE EXCEPTION 'ADM18 terminal licence remained mutable'; END IF;

 BEGIN
   PERFORM public.assign_platform_subscription(v_company,v_partial,'manual','partner',NULL,NULL,v_end,
           'Fixture statut partenaire non pris en charge');
   RAISE EXCEPTION 'ADM18 accepted an unsupported licence status';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM <> 'MANUAL_LICENCE_REQUIRED' THEN RAISE; END IF;
 END;
 v_offered := (public.assign_platform_subscription(v_company,v_partial,'manual','active',NULL,NULL,v_end,
               'Fixture licence offerte partielle')->>'subscription_id')::uuid;
 PERFORM set_config('fixture.uid',v_owner::text,true);
 PERFORM set_config('fixture.session','30000000-0000-4000-8000-000000000002',true);
 IF public.current_organization_role(v_company) IS DISTINCT FROM 'tenant_owner'
    OR NOT p6one_commercial.feature_entitled(v_company,'module.projects')
    OR p6one_commercial.feature_entitled(v_company,'module.finance')
 THEN RAISE EXCEPTION 'ADM18 partial offer did not preserve the exact module scope for its tenant owner'; END IF;
 PERFORM set_config('fixture.uid',v_founder::text,true);
 PERFORM set_config('fixture.session',v_session::text,true);
 RESET ROLE;

 IF (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id=v_company) <> 6
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id=v_company) <> 7
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_revoked AND NOT is_current AND status='cancelled')
    OR NOT EXISTS (SELECT FROM public.platform_subscriptions WHERE id=v_offered AND plan_version_id=v_partial
       AND is_current AND status='active' AND billing_cycle='manual' AND source='manual_admin'
       AND ends_at=v_end AND renews_at IS NULL)
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE resource_id=v_offered
       AND action_key='subscription_assigned' AND metadata->>'previous_subscription_id'=v_revoked::text
       AND metadata->>'seats_used'='1' AND metadata->>'seats_reserved'='1' AND metadata->>'seats_limit'='2')
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE resource_id=v_initial
       AND metadata->>'seats_used'='1' AND metadata->>'seats_reserved'='1' AND session_id=v_session)
    OR NOT EXISTS (SELECT FROM public.authorization_audit_logs WHERE resource_id=v_reactivated
       AND action_key='subscription_manual_reactivate' AND metadata->>'status'='trialing')
 THEN RAISE EXCEPTION 'ADM18 known company history, audit or seat counts incomplete'; END IF;
END
$test$;

\ir admin-licence-synthetic-company-scope-rollback.sql

DO $test$
BEGIN
 IF to_regprocedure('p6one_verified_tenant_admin.manual_licence_allowed(uuid)') IS NOT NULL
    OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8010-000000000001') <> 6
    OR (SELECT count(*) FROM public.authorization_audit_logs WHERE organization_id='d3600000-0000-4000-8010-000000000001') <> 7
 THEN RAISE EXCEPTION 'ADM18 scope rollback changed history'; END IF;
 SET LOCAL ROLE authenticated;
 IF 'd3600000-0000-4000-8010-000000000001'::uuid=ANY(public.p6_admin_manual_subscription_targets())
 THEN RAISE EXCEPTION 'ADM18 scope rollback left new target'; END IF;
 RESET ROLE;
END
$test$;

\ir admin-platform-organization-create-rollback.sql
\echo ADM18_SYNTHETIC_LICENCE_SCOPE_PASS
