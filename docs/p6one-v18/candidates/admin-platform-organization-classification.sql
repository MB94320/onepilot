-- Administrative classification only. Contracts and business access are independent.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_company_classification') IS NOT NULL
    OR to_regprocedure('p6one_admin_organization_designation.require_session()') IS NULL
    OR to_regprocedure('p6one_admin_organization_designation.governed_company(uuid)') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
    OR (SELECT count(*) FROM pg_class WHERE oid IN (
      to_regclass('public.organizations'),to_regclass('public.authorization_audit_logs')
    ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADM_COMPANY_CLASSIFICATION_PREREQUISITES'; END IF;
END
$preflight$;

ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS administrative_archived boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS administrative_classification_revision uuid;

CREATE SCHEMA p6one_admin_company_classification;
REVOKE ALL ON SCHEMA p6one_admin_company_classification FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_company_classification TO authenticated;

CREATE FUNCTION p6one_admin_company_classification.require_scope(p_organization uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE v_session uuid;
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
 THEN RAISE EXCEPTION 'ENVIRONMENT_DENIED' USING ERRCODE='42501'; END IF;
 v_session:=p6one_admin_organization_designation.require_session();
 IF NOT p6one_admin_organization_designation.governed_company(p_organization)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN v_session;
END
$fn$;

CREATE FUNCTION p6one_admin_company_classification.current_entry(p_organization uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT jsonb_build_object('id',o.id,'status',CASE WHEN o.administrative_archived THEN 'archived' ELSE 'current' END,
   'revision',o.administrative_classification_revision,'changed_at',a.occurred_at,'reason',a.reason)
 FROM public.organizations o
 LEFT JOIN public.authorization_audit_logs a ON a.id=o.administrative_classification_revision
  AND a.organization_id=o.id AND a.resource_id=o.id
  AND a.resource_type='organization' AND a.module_key='administration'
  AND a.action_key='organization_classification_changed'
  AND a.decision='allow' AND a.decision_source='platform_superadmin'
 WHERE o.id=p_organization
$fn$;

CREATE FUNCTION p6one_admin_company_classification.read_entry(p_organization uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 PERFORM p6one_admin_company_classification.require_scope(p_organization);
 RETURN p6one_admin_company_classification.current_entry(p_organization);
END
$fn$;

CREATE FUNCTION p6one_admin_company_classification.record_entry(
 p_organization uuid,p_expected_revision uuid,p_status text,p_reason text,p_request_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid;
 v_entry jsonb;
 v_prior public.authorization_audit_logs%ROWTYPE;
 v_reason text:=btrim(coalesce(p_reason,''));
BEGIN
 v_session:=p6one_admin_company_classification.require_scope(p_organization);
 IF p_status IS NULL OR p_status NOT IN ('current','archived') OR p_request_id IS NULL
    OR length(v_reason) NOT BETWEEN 12 AND 500 OR v_reason~'[[:cntrl:]]'
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 PERFORM 1 FROM public.organizations WHERE id=p_organization FOR UPDATE;
 PERFORM p6one_admin_company_classification.require_scope(p_organization);
 v_entry:=p6one_admin_company_classification.current_entry(p_organization);

 SELECT a.* INTO v_prior FROM public.authorization_audit_logs a
 WHERE a.id=p_request_id AND a.organization_id=p_organization AND a.resource_id=p_organization
  AND a.resource_type='organization' AND a.module_key='administration'
  AND a.action_key='organization_classification_changed'
  AND a.decision='allow' AND a.decision_source='platform_superadmin';
 IF FOUND THEN
  IF v_prior.user_id=auth.uid() AND v_prior.reason=v_reason
    AND v_prior.metadata->>'after_status'=p_status
    AND v_prior.metadata->>'previous_revision' IS NOT DISTINCT FROM p_expected_revision::text
    AND v_entry->>'revision'=p_request_id::text THEN RETURN v_entry; END IF;
  RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001';
 END IF;
 IF v_entry->>'revision' IS DISTINCT FROM p_expected_revision::text OR v_entry->>'status'=p_status
 THEN RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001'; END IF;
 INSERT INTO public.authorization_audit_logs(id,occurred_at,user_id,organization_id,module_key,action_key,
  resource_type,resource_id,decision,decision_source,reason,session_id,metadata)
 VALUES(p_request_id,clock_timestamp(),auth.uid(),p_organization,'administration','organization_classification_changed',
  'organization',p_organization,'allow','platform_superadmin',v_reason,v_session,
  jsonb_build_object('before_status',v_entry->>'status','after_status',p_status,
    'previous_revision',p_expected_revision));
 UPDATE public.organizations SET administrative_archived=(p_status='archived'),
  administrative_classification_revision=p_request_id
 WHERE id=p_organization;
 RETURN p6one_admin_company_classification.current_entry(p_organization);
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001';
END
$fn$;

CREATE FUNCTION public.p6_admin_company_classification(p_organization uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_company_classification.read_entry(p_organization)
$fn$;
CREATE FUNCTION public.p6_admin_set_company_classification(
 p_organization uuid,p_expected_revision uuid,p_status text,p_reason text,p_request_id uuid
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_company_classification.record_entry(p_organization,p_expected_revision,p_status,p_reason,p_request_id)
$fn$;

REVOKE ALL ON FUNCTION p6one_admin_company_classification.require_scope(uuid),
 p6one_admin_company_classification.current_entry(uuid),p6one_admin_company_classification.read_entry(uuid),
 p6one_admin_company_classification.record_entry(uuid,uuid,text,text,uuid),public.p6_admin_company_classification(uuid),
 public.p6_admin_set_company_classification(uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_company_classification.read_entry(uuid),
 p6one_admin_company_classification.record_entry(uuid,uuid,text,text,uuid),public.p6_admin_company_classification(uuid),
 public.p6_admin_set_company_classification(uuid,uuid,text,text,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
