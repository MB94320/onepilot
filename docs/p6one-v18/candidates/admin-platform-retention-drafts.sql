-- Install the canonical retention inventory and its DEMO-only draft workflow. Nothing applies retention to data.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_retention_drafts') IS NOT NULL
 OR to_regprocedure('public.p6_admin_retention_drafts(text)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_retention_draft_save(text,text,text,integer,timestamp with time zone,text)') IS NOT NULL
 OR to_regprocedure('p6one_admin_organization_designation.require_session()') IS NULL
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('public.authorization_audit_logs') AND relrowsecurity)
 OR (to_regclass('public.privacy_retention_policies') IS NOT NULL AND NOT EXISTS(
  SELECT FROM pg_class WHERE oid=to_regclass('public.privacy_retention_policies') AND relkind='r' AND relrowsecurity AND relforcerowsecurity
   AND obj_description(oid,'pg_class')='P6ONE canonical retention inventory; operational DEMO drafts only.'))
 THEN RAISE EXCEPTION 'ADM_PLATFORM_RETENTION_DRAFTS_PREREQUISITES'; END IF;
END
$preflight$;

-- Canonical table shape from 20260920000120; this cutover provides no direct reader or automatic worker.
CREATE TABLE IF NOT EXISTS public.privacy_retention_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
 data_category text NOT NULL CHECK(length(btrim(data_category)) BETWEEN 2 AND 120),
 legal_basis text NOT NULL CHECK(length(btrim(legal_basis)) BETWEEN 2 AND 240),
 retention_months integer NOT NULL CHECK(retention_months BETWEEN 1 AND 1200),
 action_after_expiry text NOT NULL CHECK(action_after_expiry IN ('review','archive','anonymize_candidate','delete_candidate')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','inactive','archived')),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE NULLS NOT DISTINCT(organization_id,data_category)
);
ALTER TABLE public.privacy_retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_retention_policies FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.privacy_retention_policies FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE public.privacy_retention_policies IS 'P6ONE canonical retention inventory; operational DEMO drafts only.';

CREATE SCHEMA p6one_admin_retention_drafts;
REVOKE ALL ON SCHEMA p6one_admin_retention_drafts FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_retention_drafts TO authenticated;

CREATE FUNCTION p6one_admin_retention_drafts.require_session()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
 THEN RAISE EXCEPTION 'FOUNDER_DEMO_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN p6one_admin_organization_designation.require_session();
END
$fn$;

CREATE FUNCTION p6one_admin_retention_drafts.snapshot(p public.privacy_retention_policies)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT jsonb_build_object('category',p.data_category,'basis',p.legal_basis,'months',p.retention_months,'state',p.status,'revision',p.updated_at)
$fn$;

CREATE FUNCTION p6one_admin_retention_drafts.read_page(p_after text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE v_rows jsonb; v_next text;
BEGIN
 PERFORM p6one_admin_retention_drafts.require_session();
 IF p_after IS NOT NULL AND (length(p_after)>120 OR p_after !~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$')
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 WITH page AS MATERIALIZED (
  SELECT p.data_category AS category,p6one_admin_retention_drafts.snapshot(p) AS draft
  FROM public.privacy_retention_policies p WHERE p.organization_id IS NULL AND p.created_by=auth.uid()
   AND p.status='draft' AND p.action_after_expiry='review' AND p.data_category ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
   AND (p_after IS NULL OR p.data_category COLLATE "C">p_after COLLATE "C") ORDER BY p.data_category COLLATE "C" LIMIT 51
 ), displayed AS(SELECT * FROM page ORDER BY category COLLATE "C" LIMIT 50)
 SELECT coalesce(jsonb_agg(draft ORDER BY category COLLATE "C"),'[]'::jsonb),
   CASE WHEN (SELECT count(*) FROM page)>50 THEN (SELECT category FROM displayed ORDER BY category COLLATE "C" DESC LIMIT 1) END
 INTO v_rows,v_next FROM displayed;
 RETURN jsonb_build_object('drafts',v_rows,'next_after',v_next);
END
$fn$;

CREATE FUNCTION p6one_admin_retention_drafts.save(p_action text,p_category text,p_basis text,p_months integer,p_revision timestamptz,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid:=p6one_admin_retention_drafts.require_session();
 v_actor uuid:=auth.uid();
 v_draft public.privacy_retention_policies%ROWTYPE;
 v_basis text:=btrim(coalesce(p_basis,''));
 v_reason text:=btrim(coalesce(p_reason,''));
 v_before jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('create','update','archive') OR p_category IS NULL OR length(p_category)>120
  OR p_category !~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$' OR length(v_reason) NOT BETWEEN 12 AND 500
  OR (p_action='create') IS DISTINCT FROM (p_revision IS NULL)
  OR (p_action IN ('create','update') AND (length(v_basis) NOT BETWEEN 2 AND 240 OR v_basis~'[[:cntrl:]]' OR p_months IS NULL OR p_months NOT BETWEEN 1 AND 1200))
  OR (p_action='archive' AND (p_basis IS NOT NULL OR p_months IS NOT NULL))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 IF p_action='create' THEN
  INSERT INTO public.privacy_retention_policies(organization_id,data_category,legal_basis,retention_months,action_after_expiry,status,created_by)
   VALUES(NULL,p_category,v_basis,p_months,'review','draft',v_actor)
   ON CONFLICT(organization_id,data_category) DO NOTHING RETURNING * INTO v_draft;
  IF NOT FOUND THEN
   SELECT * INTO v_draft FROM public.privacy_retention_policies WHERE organization_id IS NULL AND data_category=p_category FOR UPDATE;
   IF FOUND AND v_draft.created_by=v_actor AND v_draft.status='draft' AND v_draft.action_after_expiry='review'
    AND v_draft.legal_basis=v_basis AND v_draft.retention_months=p_months
   THEN RETURN p6one_admin_retention_drafts.snapshot(v_draft); END IF;
   RAISE EXCEPTION 'RETENTION_DRAFT_CONFLICT' USING ERRCODE='40001';
  END IF;
 ELSE
  SELECT * INTO v_draft FROM public.privacy_retention_policies WHERE organization_id IS NULL AND data_category=p_category FOR UPDATE;
  IF NOT FOUND OR v_draft.created_by IS DISTINCT FROM v_actor OR v_draft.action_after_expiry<>'review'
  THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
  IF p_action='archive' AND v_draft.status='archived' THEN RETURN p6one_admin_retention_drafts.snapshot(v_draft); END IF;
  IF v_draft.status<>'draft' OR v_draft.updated_at IS DISTINCT FROM p_revision
  THEN RAISE EXCEPTION 'RETENTION_DRAFT_CONFLICT' USING ERRCODE='40001'; END IF;
  v_before:=p6one_admin_retention_drafts.snapshot(v_draft);
  IF p_action='archive' THEN
   UPDATE public.privacy_retention_policies SET status='archived',updated_at=clock_timestamp() WHERE id=v_draft.id RETURNING * INTO v_draft;
  ELSE
   IF v_draft.legal_basis=v_basis AND v_draft.retention_months=p_months THEN RETURN v_before; END IF;
   UPDATE public.privacy_retention_policies SET legal_basis=v_basis,retention_months=p_months,updated_at=clock_timestamp()
    WHERE id=v_draft.id RETURNING * INTO v_draft;
  END IF;
 END IF;
 INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,
    decision,decision_source,reason,session_id,metadata)
 VALUES(v_actor,NULL,'administration','privacy_retention_policy_changed','privacy_retention_policy',v_draft.id,
   'allow','platform_superadmin',v_reason,v_session,jsonb_build_object('operation',p_action,'category',v_draft.data_category,
   'before',v_before,'after',p6one_admin_retention_drafts.snapshot(v_draft)));
 RETURN p6one_admin_retention_drafts.snapshot(v_draft);
END
$fn$;

CREATE FUNCTION public.p6_admin_retention_drafts(p_after text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_retention_drafts.read_page(p_after)
$fn$;
CREATE FUNCTION public.p6_admin_retention_draft_save(p_action text,p_category text,p_basis text,p_months integer,p_revision timestamptz,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_retention_drafts.save(p_action,p_category,p_basis,p_months,p_revision,p_reason)
$fn$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_admin_retention_drafts FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6_admin_retention_drafts(text),public.p6_admin_retention_draft_save(text,text,text,integer,timestamptz,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_retention_drafts.read_page(text),p6one_admin_retention_drafts.save(text,text,text,integer,timestamptz,text),
 public.p6_admin_retention_drafts(text),public.p6_admin_retention_draft_save(text,text,text,integer,timestamptz,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
