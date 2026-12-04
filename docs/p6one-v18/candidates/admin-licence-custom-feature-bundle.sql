-- Extend the existing DEMO manual offer command to the reviewed Quality/CAPA bundle.
-- The Quality module remains required. This migration assigns no licence.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'p6one_admin_custom_licence.assign(uuid,uuid,text,text[],integer,timestamptz,timestamptz,text)')) IS DISTINCT FROM '07a2e8041379eea9c536e1864c2b1960'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'p6one_commercial.feature_authorized(uuid,text,text)')) IS DISTINCT FROM '6c8e2e1056925fab755fdcc84c677e50'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'public.p6_feature_authorized(uuid,text,text)')) IS DISTINCT FROM '11706e0341f19253f8ee2a7098560fd7'
 OR NOT EXISTS (
   SELECT FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
   WHERE c.oid=to_regclass('public.project_nonconformities') AND c.relrowsecurity
     AND p.polname='organization_nc_read_boundary' AND NOT p.polpermissive AND p.polcmd='r'
     AND pg_get_expr(p.polqual,p.polrelid) LIKE '%p6_feature_authorized(organization_id, ''quality.capa''%')
 OR NOT EXISTS (
   SELECT FROM p6one_commercial.feature_catalog f JOIN public.canonical_entitlement_registry r
       ON r.entitlement_key=f.entitlement_key
   WHERE f.feature_key='quality.capa' AND f.availability='AVAILABLE'
     AND f.entitlement_key='feature.quality_advanced' AND r.module_key='quality')
 THEN RAISE EXCEPTION 'ADM18_CUSTOM_FEATURE_BASELINE'; END IF;
END
$preflight$;

-- Restrict selection to the bundle already enforced by the business guards.
CREATE VIEW p6one_admin_custom_licence.eligible_features AS
 SELECT r.entitlement_key,r.module_key,f.feature_key
 FROM public.canonical_entitlement_registry r
 JOIN p6one_commercial.feature_catalog f ON f.entitlement_key=r.entitlement_key
 JOIN p6one_admin_custom_licence.eligible_modules m ON m.module_key=r.module_key
 WHERE r.entitlement_key='feature.quality_advanced' AND r.module_key='quality'
   AND f.feature_key='quality.capa' AND f.availability='AVAILABLE';
REVOKE ALL ON p6one_admin_custom_licence.eligible_features FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_admin_custom_licence.assign_features(
 p_tenant uuid,p_expected_subscription uuid,p_kind text,p_modules text[],p_features text[],p_seats integer,
 p_starts_at timestamptz,p_ends_at timestamptz,p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid:=p6one_admin_custom_licence.require_tenant(p_tenant);
 v_actor uuid:=auth.uid();
 v_modules text[];
 v_features text[];
 v_entitlements jsonb;
 v_reason text:=btrim(coalesce(p_reason,''));
 v_current uuid;
 v_code text;
 v_label text;
 v_plan uuid;
 v_version uuid;
 v_status text;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('offered','pilot','partner') OR p_seats IS NULL OR p_seats<1
 THEN RAISE EXCEPTION 'CUSTOM_LICENCE_INVALID' USING ERRCODE='22023'; END IF;
 SELECT array_agg(module_key ORDER BY module_key), jsonb_agg('module.'||module_key ORDER BY module_key)
 INTO v_modules,v_entitlements
 FROM p6one_admin_custom_licence.eligible_modules WHERE module_key=ANY(p_modules);
 IF v_modules IS NULL OR cardinality(v_modules) IS DISTINCT FROM cardinality(p_modules)
 THEN RAISE EXCEPTION 'CUSTOM_LICENCE_MODULES_INVALID' USING ERRCODE='22023'; END IF;

 -- Use the same organization lock as assignment, membership and seat reservation.
 PERFORM FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_admin_custom_licence.require_tenant(p_tenant);
 SELECT id INTO v_current FROM public.platform_subscriptions WHERE organization_id=p_tenant AND is_current FOR UPDATE;
 IF v_current IS DISTINCT FROM p_expected_subscription
 THEN RAISE EXCEPTION 'MANUAL_LICENCE_CHANGED' USING ERRCODE='40001'; END IF;
 SELECT coalesce(array_agg(DISTINCT f.entitlement_key ORDER BY f.entitlement_key),ARRAY[]::text[]) INTO v_features
 FROM p6one_admin_custom_licence.eligible_features f
 WHERE f.module_key=ANY(v_modules) AND f.entitlement_key=ANY(p_features);
 IF cardinality(v_features) IS DISTINCT FROM cardinality(p_features)
 THEN RAISE EXCEPTION 'CUSTOM_LICENCE_FEATURES_INVALID' USING ERRCODE='22023'; END IF;
 v_entitlements := (SELECT jsonb_agg(key ORDER BY key)
   FROM jsonb_array_elements_text(v_entitlements || to_jsonb(v_features)) key);

 -- Identical private offer shapes share a canonical frozen plan version.
 v_code := 'qa-manual-'||p_kind||'-'||md5(CASE WHEN cardinality(v_features)=0
  THEN jsonb_build_array(p_seats,v_modules)::text
  ELSE jsonb_build_array(p_seats,v_modules,v_features)::text END);
 v_label := CASE p_kind WHEN 'pilot' THEN 'Licence pilote sur mesure'
   WHEN 'partner' THEN 'Licence partenaire sur mesure' ELSE 'Licence offerte sur mesure' END;
 v_status := CASE p_kind WHEN 'pilot' THEN 'trialing' ELSE 'active' END;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_code,0));
 SELECT id INTO v_plan FROM public.platform_plans WHERE code=v_code;
 IF v_plan IS NULL THEN
  INSERT INTO public.platform_plans(code,name,status,is_public,is_qa_only,self_service_enabled,quote_only,created_by)
   VALUES(v_code,v_label,'active',false,true,false,false,v_actor) RETURNING id INTO v_plan;
  -- New private plans must not activate the entitlement compatibility bridge for v1/v2.
  INSERT INTO public.platform_plan_versions(
   plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,created_by
  ) VALUES(v_plan,3,'EUR',NULL,NULL,p_seats,0,v_entitlements,v_actor) RETURNING id INTO v_version;
  INSERT INTO public.canonical_plan_entitlements(plan_version_id,entitlement_key,enabled)
   SELECT v_version,entitlement,true FROM jsonb_array_elements_text(v_entitlements) entitlement;
  INSERT INTO public.authorization_audit_logs(
   user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,session_id,metadata
  ) VALUES(v_actor,NULL,'administration','platform_plan_version_created','platform_plan',v_plan,
           'allow','platform_superadmin',v_reason,v_session,
           jsonb_build_object('version_id',v_version,'version',3,'status','active','is_public',false,'is_qa_only',true,
                              'manual_licence_kind',p_kind,'modules',v_modules,'seats_limit',p_seats)
           || CASE WHEN cardinality(v_features)=0 THEN '{}'::jsonb
                   ELSE jsonb_build_object('features',v_features) END);
 ELSE
  SELECT v.id INTO v_version FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
   WHERE p.id=v_plan AND p.status='active' AND p.is_qa_only AND NOT p.is_public AND NOT p.self_service_enabled
   AND v.version=3 AND v.included_seats=p_seats AND v.entitlements=v_entitlements
   AND v.price_monthly IS NULL AND v.price_annual IS NULL
   AND v_entitlements=(SELECT coalesce(jsonb_agg(pe.entitlement_key ORDER BY pe.entitlement_key),'[]'::jsonb)
      FROM public.canonical_plan_entitlements pe WHERE pe.plan_version_id=v.id AND pe.enabled);
  IF v_version IS NULL THEN RAISE EXCEPTION 'CUSTOM_LICENCE_PLAN_CONFLICT' USING ERRCODE='55000'; END IF;
 END IF;

 RETURN public.assign_platform_subscription(p_tenant,v_version,'manual',v_status,p_starts_at,NULL,p_ends_at,v_reason)
     || jsonb_build_object('kind',p_kind,'plan_version_id',v_version,'modules',v_modules,'features',v_features,'ends_at',p_ends_at);
END
$fn$;

CREATE OR REPLACE FUNCTION p6one_admin_custom_licence.assign(
 p_tenant uuid,p_expected_subscription uuid,p_kind text,p_modules text[],p_seats integer,
 p_starts_at timestamptz,p_ends_at timestamptz,p_reason text
)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_custom_licence.assign_features(p_tenant,p_expected_subscription,p_kind,p_modules,ARRAY[]::text[],p_seats,p_starts_at,p_ends_at,p_reason) - 'features'
$fn$;

CREATE FUNCTION public.p6_admin_assign_custom_manual_licence_features(
 p_tenant uuid,p_expected_subscription uuid,p_kind text,p_modules text[],p_features text[],p_seats integer,
 p_starts_at timestamptz,p_ends_at timestamptz,p_reason text
)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_custom_licence.assign_features(p_tenant,p_expected_subscription,p_kind,p_modules,p_features,p_seats,p_starts_at,p_ends_at,p_reason)
$fn$;

CREATE FUNCTION public.p6_admin_custom_manual_licence_feature_options(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE v_options jsonb;
BEGIN
 -- The existing options command verifies Founder AAL2, tenant and provider.
 v_options:=p6one_admin_custom_licence.options(p_tenant);
 RETURN jsonb_build_object('organization_id',v_options->'organization_id',
   'current_subscription_id',v_options->'current_subscription_id',
   'features',(SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY f.entitlement_key),'[]'::jsonb)
              FROM p6one_admin_custom_licence.eligible_features f));
END
$fn$;

REVOKE ALL ON FUNCTION p6one_admin_custom_licence.assign_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text),
 public.p6_admin_assign_custom_manual_licence_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text),
 public.p6_admin_custom_manual_licence_feature_options(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_assign_custom_manual_licence_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text),
 public.p6_admin_custom_manual_licence_feature_options(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
