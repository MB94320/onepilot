-- Internal, unpublished catalogue drafts for the DEMO project. No plan version or subscription is created.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_plan_drafts') IS NOT NULL
 OR to_regprocedure('public.p6_admin_plan_drafts(text)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_plan_draft_save(text,text,text,text,timestamp with time zone,text)') IS NOT NULL
 OR to_regprocedure('p6one_admin_organization_designation.require_session()') IS NULL
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 OR (SELECT count(*) FROM pg_class WHERE oid IN (to_regclass('public.platform_plans'),
   to_regclass('public.platform_plan_versions'),to_regclass('public.authorization_audit_logs')) AND relrowsecurity)<>3
 THEN RAISE EXCEPTION 'ADM_PLATFORM_PLAN_DRAFTS_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_plan_drafts;
REVOKE ALL ON SCHEMA p6one_admin_plan_drafts FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_plan_drafts TO authenticated;

CREATE FUNCTION p6one_admin_plan_drafts.require_session()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
 THEN RAISE EXCEPTION 'FOUNDER_DEMO_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN p6one_admin_organization_designation.require_session();
END
$fn$;

CREATE FUNCTION p6one_admin_plan_drafts.owned_draft(p public.platform_plans)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p.code ~ '^qa-draft-[a-z0-9]+(-[a-z0-9]+)*$' AND p.created_by=auth.uid() AND p.is_qa_only
  AND NOT p.is_public AND NOT p.self_service_enabled AND NOT p.featured AND NOT p.quote_only
  AND NOT EXISTS(SELECT FROM public.platform_plan_versions v WHERE v.plan_id=p.id)
  AND EXISTS(SELECT FROM public.authorization_audit_logs a WHERE a.user_id=auth.uid() AND a.resource_id=p.id
   AND a.organization_id IS NULL AND a.module_key='administration' AND a.action_key='platform_plan_draft_created'
   AND a.resource_type='platform_plan' AND a.decision='allow' AND a.decision_source='platform_superadmin'
   AND a.metadata->>'code'=p.code AND a.session_id IS NOT NULL)
$fn$;

CREATE FUNCTION p6one_admin_plan_drafts.snapshot(p public.platform_plans)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT jsonb_build_object('code',p.code,'name',p.name,'description',p.description,'status',p.status,'revision',p.updated_at)
$fn$;

CREATE FUNCTION p6one_admin_plan_drafts.read_page(p_after text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE v_rows jsonb; v_next text;
BEGIN
 PERFORM p6one_admin_plan_drafts.require_session();
 IF p_after IS NOT NULL AND (length(p_after)>64 OR p_after !~ '^qa-draft-[a-z0-9]+(-[a-z0-9]+)*$')
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 WITH page AS MATERIALIZED (
  SELECT p.code,p6one_admin_plan_drafts.snapshot(p) AS draft FROM public.platform_plans p
   WHERE (p_after IS NULL OR p.code COLLATE "C" > p_after COLLATE "C") AND p.status='draft' AND p.archived_at IS NULL
     AND p6one_admin_plan_drafts.owned_draft(p) ORDER BY p.code COLLATE "C" LIMIT 51
 ), displayed AS (SELECT * FROM page ORDER BY code COLLATE "C" LIMIT 50)
 SELECT coalesce(jsonb_agg(draft ORDER BY code COLLATE "C"),'[]'::jsonb),
   CASE WHEN (SELECT count(*) FROM page)>50 THEN (SELECT code FROM displayed ORDER BY code COLLATE "C" DESC LIMIT 1) END
 INTO v_rows,v_next FROM displayed;
 RETURN jsonb_build_object('drafts',v_rows,'next_after',v_next);
END
$fn$;

CREATE FUNCTION p6one_admin_plan_drafts.save(p_action text,p_code text,p_name text,p_description text,p_expected_revision timestamptz,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid:=p6one_admin_plan_drafts.require_session();
 v_actor uuid:=auth.uid();
 v_plan public.platform_plans%ROWTYPE;
 v_name text:=btrim(coalesce(p_name,''));
 v_description text:=nullif(btrim(coalesce(p_description,'')),'');
 v_reason text:=btrim(coalesce(p_reason,''));
 v_before jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('create','update','archive') OR p_code IS NULL OR length(p_code)>64
  OR p_code !~ '^qa-draft-[a-z0-9]+(-[a-z0-9]+)*$' OR length(v_reason) NOT BETWEEN 12 AND 500
  OR (p_action='create') IS DISTINCT FROM (p_expected_revision IS NULL)
  OR (p_action IN ('create','update') AND (length(v_name) NOT BETWEEN 2 AND 120 OR v_name~'[[:cntrl:]]' OR length(v_description)>500))
  OR (p_action='archive' AND (p_name IS NOT NULL OR p_description IS NOT NULL))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 IF p_action='create' THEN
  INSERT INTO public.platform_plans(code,name,description,status,created_by,featured,is_public,is_qa_only,self_service_enabled,quote_only)
   VALUES(p_code,v_name,v_description,'draft',v_actor,false,false,true,false,false) ON CONFLICT(code) DO NOTHING RETURNING * INTO v_plan;
  IF NOT FOUND THEN
   SELECT * INTO v_plan FROM public.platform_plans p WHERE p.code=p_code FOR UPDATE;
   IF FOUND AND p6one_admin_plan_drafts.owned_draft(v_plan) AND v_plan.status='draft' AND v_plan.archived_at IS NULL
     AND v_plan.name=v_name AND v_plan.description IS NOT DISTINCT FROM v_description
   THEN RETURN p6one_admin_plan_drafts.snapshot(v_plan); END IF;
   RAISE EXCEPTION 'PLAN_DRAFT_CONFLICT' USING ERRCODE='40001';
  END IF;
 ELSE
  SELECT * INTO v_plan FROM public.platform_plans p WHERE p.code=p_code FOR UPDATE;
  IF NOT FOUND OR NOT coalesce(p6one_admin_plan_drafts.owned_draft(v_plan),false)
    OR (p_action='update' AND (v_plan.status<>'draft' OR v_plan.archived_at IS NOT NULL))
  THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
  IF p_action='archive' AND v_plan.status='archived' AND v_plan.archived_at IS NOT NULL
  THEN RETURN p6one_admin_plan_drafts.snapshot(v_plan); END IF;
  IF v_plan.status<>'draft' OR v_plan.archived_at IS NOT NULL OR v_plan.updated_at IS DISTINCT FROM p_expected_revision
  THEN RAISE EXCEPTION 'PLAN_DRAFT_CONFLICT' USING ERRCODE='40001'; END IF;
  v_before:=p6one_admin_plan_drafts.snapshot(v_plan);
  IF p_action='archive' THEN
   UPDATE public.platform_plans SET status='archived',archived_at=statement_timestamp(),updated_at=clock_timestamp()
    WHERE id=v_plan.id RETURNING * INTO v_plan;
  ELSE
   IF v_plan.name=v_name AND v_plan.description IS NOT DISTINCT FROM v_description THEN RETURN v_before; END IF;
   UPDATE public.platform_plans SET name=v_name,description=v_description,updated_at=clock_timestamp()
    WHERE id=v_plan.id RETURNING * INTO v_plan;
  END IF;
 END IF;
 INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,
   decision,decision_source,reason,session_id,metadata)
 VALUES(v_actor,NULL,'administration',CASE p_action WHEN 'create' THEN 'platform_plan_draft_created'
   WHEN 'update' THEN 'platform_plan_draft_updated' ELSE 'platform_plan_draft_archived' END,'platform_plan',v_plan.id,
   'allow','platform_superadmin',v_reason,v_session,jsonb_build_object('code',v_plan.code,'before',v_before,'after',p6one_admin_plan_drafts.snapshot(v_plan)));
 RETURN p6one_admin_plan_drafts.snapshot(v_plan);
END
$fn$;

CREATE FUNCTION public.p6_admin_plan_drafts(p_after text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_plan_drafts.read_page(p_after)
$fn$;
CREATE FUNCTION public.p6_admin_plan_draft_save(p_action text,p_code text,p_name text,p_description text,p_expected_revision timestamptz,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_plan_drafts.save(p_action,p_code,p_name,p_description,p_expected_revision,p_reason)
$fn$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_admin_plan_drafts FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6_admin_plan_drafts(text),public.p6_admin_plan_draft_save(text,text,text,text,timestamptz,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_plan_drafts.read_page(text),p6one_admin_plan_drafts.save(text,text,text,text,timestamptz,text),
 public.p6_admin_plan_drafts(text),public.p6_admin_plan_draft_save(text,text,text,text,timestamptz,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
