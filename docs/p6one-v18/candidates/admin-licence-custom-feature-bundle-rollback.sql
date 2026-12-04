-- Restore the module-only command and preserve issued contracts and audit.
-- Revoke any selected feature-bearing contract via the existing lifecycle first.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'p6one_admin_custom_licence.assign(uuid,uuid,text,text[],integer,timestamptz,timestamptz,text)')) IS DISTINCT FROM '4da1af410d88b77d2bbfa7e64ee9226a'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'p6one_admin_custom_licence.assign_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text)')) IS DISTINCT FROM 'e28d567942fbf2ac4337a40bfbc56690'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'public.p6_admin_assign_custom_manual_licence_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text)')) IS DISTINCT FROM 'd80e29fcabe1d1f881b31b3abb6666e7'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
     'public.p6_admin_custom_manual_licence_feature_options(uuid)')) IS DISTINCT FROM 'fe3b9fa5f28205089e55d834317e2914'
 THEN RAISE EXCEPTION 'ADM18_CUSTOM_FEATURE_ROLLBACK_BASELINE'; END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION p6one_admin_custom_licence.assign(
 p_tenant uuid,p_expected_subscription uuid,p_kind text,p_modules text[],p_seats integer,
 p_starts_at timestamptz,p_ends_at timestamptz,p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid:=p6one_admin_custom_licence.require_tenant(p_tenant);
 v_actor uuid:=auth.uid();
 v_modules text[];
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

 -- Identical private offer shapes share a canonical frozen plan version.
 v_code := 'qa-manual-'||p_kind||'-'||md5(jsonb_build_array(p_seats,v_modules)::text);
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
                              'manual_licence_kind',p_kind,'modules',v_modules,'seats_limit',p_seats));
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
     || jsonb_build_object('kind',p_kind,'plan_version_id',v_version,'modules',v_modules,'ends_at',p_ends_at);
END
$fn$;

DROP FUNCTION public.p6_admin_assign_custom_manual_licence_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text);
DROP FUNCTION public.p6_admin_custom_manual_licence_feature_options(uuid);
DROP FUNCTION p6one_admin_custom_licence.assign_features(uuid,uuid,text,text[],text[],integer,timestamptz,timestamptz,text);
DROP VIEW p6one_admin_custom_licence.eligible_features;
NOTIFY pgrst,'reload schema';
COMMIT;
