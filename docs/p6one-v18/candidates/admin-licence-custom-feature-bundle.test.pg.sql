\set ON_ERROR_STOP on
\ir quality-commercial-feature-guard.fixture.sql

INSERT INTO public.canonical_entitlement_registry(module_key,entitlement_key) VALUES ('quality','feature.quality_advanced');
INSERT INTO p6one_commercial.feature_catalog(feature_key,entitlement_key,availability)
 VALUES ('quality.capa','feature.quality_advanced','AVAILABLE');
INSERT INTO public.canonical_role_permissions VALUES ('tenant_owner','quality','READ');

-- Same deployed NC SELECT predicate, against disposable synthetic rows.
CREATE TABLE public.project_nonconformities (organization_id uuid,project_id uuid,nonconformity_type text);
ALTER TABLE public.project_nonconformities ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.project_nonconformities TO authenticated;
CREATE POLICY organization_nc_read ON public.project_nonconformities FOR SELECT TO authenticated
 USING (project_id IS NULL AND nonconformity_type='organization');
CREATE POLICY organization_nc_read_boundary ON public.project_nonconformities AS RESTRICTIVE
 FOR SELECT TO authenticated USING (project_id IS NOT NULL OR (
   nonconformity_type='organization' AND public.p6one_authorize(organization_id,'quality','READ')
   AND public.p6_feature_authorized(organization_id,'quality.capa','READ')
 ));

\ir admin-licence-custom-feature-bundle.sql

DO $test$
DECLARE
 company constant uuid:='d3600000-0000-4000-8010-000000000005';
 foreign_tenant constant uuid:='d3600000-0000-4000-8004-000000000000';
 founder constant uuid:='20000000-0000-4000-8000-000000000001';
 owner_user constant uuid:='20000000-0000-4000-8000-000000000002';
 founder_session constant uuid:='30000000-0000-4000-8000-000000000001';
 owner_session constant uuid:='30000000-0000-4000-8000-000000000002';
 expires_at constant timestamptz:=statement_timestamp()+interval '1 day';
 capa constant text[]:=ARRAY['feature.quality_advanced'];
 quality_only uuid;
 feature_subscription uuid;
 old_plan uuid;
 offer jsonb;
 invalid_features text[];
BEGIN
 INSERT INTO public.project_nonconformities VALUES (company,NULL,'organization'), (foreign_tenant,NULL,'organization');
 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true),
         set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true),set_config('fixture.aal','aal2',true);
 SET LOCAL ROLE authenticated;
 PERFORM public.p6_admin_create_organization(company,'Fixture CAPA Licence','qa-capa-licence',owner_user,'Fixture CAPA licence creation');
 offer:=public.p6_admin_assign_custom_manual_licence(company,NULL,'pilot',ARRAY['quality'],2,NULL,expires_at,'Fixture module-only contract');
 quality_only:=(offer->>'subscription_id')::uuid;
 old_plan:=(offer->>'plan_version_id')::uuid;
 IF offer ? 'features' OR offer->'modules'<>'["quality"]'::jsonb THEN RAISE EXCEPTION 'Old client contract changed'; END IF;
 offer:=public.p6_admin_custom_manual_licence_feature_options(company);
 IF offer->>'organization_id' IS DISTINCT FROM company::text OR offer->>'current_subscription_id' IS DISTINCT FROM quality_only::text
 OR offer->'features' IS DISTINCT FROM '[{"feature_key":"quality.capa","module_key":"quality","entitlement_key":"feature.quality_advanced"}]'::jsonb
 THEN RAISE EXCEPTION 'Feature options do not attest the exact commercial scope'; END IF;
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6_admin_custom_manual_licence_feature_options(company);
  RAISE EXCEPTION 'Feature options exposed without AAL2';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.p6_admin_custom_manual_licence_feature_options(foreign_tenant);
  RAISE EXCEPTION 'Feature options exposed for unrelated organization';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF NOT public.p6one_authorize(company,'quality','READ') OR public.p6_feature_authorized(company,'quality.capa','READ')
    OR EXISTS(SELECT FROM public.project_nonconformities)
 THEN RAISE EXCEPTION 'Module-only licence leaked CAPA or lost Quality'; END IF;
 BEGIN
  PERFORM public.p6_admin_assign_custom_manual_licence_features(company,quality_only,'pilot',ARRAY['quality'],capa,2,NULL,expires_at,'Fixture ordinary user refused');
  RAISE EXCEPTION 'Ordinary owner assigned commercial features';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true);
 FOREACH invalid_features SLICE 1 IN ARRAY ARRAY[ARRAY['feature.quality_advanced','feature.quality_advanced'],ARRAY['feature.quality_advanced','feature.ai_advanced']] LOOP
  BEGIN
   PERFORM public.p6_admin_assign_custom_manual_licence_features(company,quality_only,'pilot',ARRAY['quality'],invalid_features,2,NULL,expires_at,'Fixture invalid feature input');
   RAISE EXCEPTION 'Unexpected feature selection';
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CUSTOM_LICENCE_FEATURES_INVALID' THEN RAISE; END IF; END;
 END LOOP;
 BEGIN
  PERFORM public.p6_admin_assign_custom_manual_licence_features(company,quality_only,'pilot',ARRAY['projects'],capa,2,NULL,expires_at,'Fixture missing parent module');
  RAISE EXCEPTION 'Allowed CAPA without parent Quality module';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CUSTOM_LICENCE_FEATURES_INVALID' THEN RAISE; END IF; END;
 RESET ROLE;
 INSERT INTO public.admin_user_invitations VALUES (company,'feature-seat@example.invalid','pending',NULL,expires_at,NULL);
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.p6_admin_assign_custom_manual_licence_features(company,quality_only,'pilot',ARRAY['quality'],capa,1,NULL,expires_at,'Fixture capacity reduction refused');
  RAISE EXCEPTION 'Feature contract bypassed reserved seats';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF; END;

 offer:=public.p6_admin_assign_custom_manual_licence_features(company,quality_only,'pilot',ARRAY['quality'],capa,2,NULL,expires_at,'Fixture explicit CAPA contract');
 feature_subscription:=(offer->>'subscription_id')::uuid;
 IF offer->'features' IS DISTINCT FROM to_jsonb(capa) OR (offer->>'plan_version_id')::uuid=old_plan OR feature_subscription=quality_only
 THEN RAISE EXCEPTION 'Feature contract identity invalid'; END IF;

 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF NOT public.p6_feature_authorized(company,'quality.capa','READ')
    OR public.p6_feature_authorized(foreign_tenant,'quality.capa','READ')
    OR NOT EXISTS(SELECT FROM public.project_nonconformities WHERE organization_id=company)
    OR EXISTS(SELECT FROM public.project_nonconformities WHERE organization_id=foreign_tenant)
 THEN RAISE EXCEPTION 'CAPA not effective through existing RLS or leaked to another tenant'; END IF;

 PERFORM set_config('fixture.uid',founder::text,true),set_config('fixture.session',founder_session::text,true);
 PERFORM public.p6_admin_manual_subscription_transition(company,feature_subscription,'revoke',NULL,'Fixture revoke CAPA contract');
 PERFORM set_config('fixture.uid',owner_user::text,true),set_config('fixture.session',owner_session::text,true);
 IF public.p6_feature_authorized(company,'quality.capa','READ') OR EXISTS(SELECT FROM public.project_nonconformities)
 THEN RAISE EXCEPTION 'Revoked CAPA still accessible'; END IF;
 RESET ROLE;
END
$test$;

\ir admin-licence-custom-feature-bundle-rollback.sql

SELECT public.assert_case(to_regprocedure('public.p6_admin_assign_custom_manual_licence_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text)') IS NULL
 AND to_regprocedure('public.p6_admin_custom_manual_licence_feature_options(uuid)') IS NULL
 AND (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8010-000000000005')=3
 AND EXISTS(SELECT FROM public.authorization_audit_logs WHERE resource_type='platform_plan' AND metadata->'features' @> '["feature.quality_advanced"]'),
 'rollback leaves the subscription and feature audit history');
\echo ADM18_CUSTOM_FEATURE_BUNDLE_QUALIFIED
