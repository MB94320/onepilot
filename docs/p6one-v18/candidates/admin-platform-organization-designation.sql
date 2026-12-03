-- Change the administrative designation of a governed QA company. No tenant membership is needed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_organization_designation') IS NOT NULL
    OR to_regprocedure('public.p6_admin_organization_designation(uuid)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_rename_organization(uuid,text,text,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_platform_organization_registry(integer,text,text)') IS NULL
    OR to_regprocedure('public.is_platform_superadmin()') IS NULL
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
    OR (SELECT count(*) FROM pg_class WHERE oid IN (
      to_regclass('public.organizations'),to_regclass('public.authorization_audit_logs')
    ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADM_ORGANIZATION_DESIGNATION_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_organization_designation;
REVOKE ALL ON SCHEMA p6one_admin_organization_designation FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_organization_designation TO authenticated;

CREATE FUNCTION p6one_admin_organization_designation.require_session()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE v_session uuid;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF public.is_platform_superadmin() IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 v_session:=p6one_session_read.require_active(true);
 IF v_session IS NULL THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;
 RETURN v_session;
END
$fn$;

CREATE FUNCTION p6one_admin_organization_designation.governed_company(p_organization uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(
  SELECT FROM public.organizations o JOIN public.authorization_audit_logs a ON a.organization_id=o.id
  WHERE o.id=p_organization AND o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
   AND a.resource_id=o.id AND a.user_id=auth.uid() AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
   AND a.module_key='administration' AND a.action_key='organization_created'
   AND a.resource_type='organization' AND a.decision='allow' AND a.decision_source='platform_superadmin'
   AND a.metadata->>'slug'=o.slug AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
 )
$fn$;

CREATE FUNCTION p6one_admin_organization_designation.read_name(p_organization uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE v_name text;
BEGIN
 PERFORM p6one_admin_organization_designation.require_session();
 IF NOT p6one_admin_organization_designation.governed_company(p_organization)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT o.name INTO STRICT v_name FROM public.organizations o WHERE o.id=p_organization;
 RETURN jsonb_build_object('id',p_organization,'name',v_name);
END
$fn$;

CREATE FUNCTION p6one_admin_organization_designation.rename_company(
 p_organization uuid,p_expected_name text,p_name text,p_reason text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_actor uuid:=auth.uid();
 v_session uuid;
 v_current_name text;
 v_name text:=btrim(coalesce(p_name,''));
 v_reason text:=btrim(coalesce(p_reason,''));
BEGIN
 v_session:=p6one_admin_organization_designation.require_session();
 IF p_organization IS NULL OR length(coalesce(p_expected_name,'')) NOT BETWEEN 3 AND 120
    OR length(v_name) NOT BETWEEN 3 AND 120 OR v_name~'[[:cntrl:]]'
    OR length(v_reason) NOT BETWEEN 12 AND 500
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 IF NOT p6one_admin_organization_designation.governed_company(p_organization)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;

 SELECT o.name INTO v_current_name FROM public.organizations o WHERE o.id=p_organization FOR UPDATE;
 IF NOT FOUND OR NOT p6one_admin_organization_designation.governed_company(p_organization)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_current_name=v_name AND (v_current_name=p_expected_name OR EXISTS(
  SELECT FROM public.authorization_audit_logs a
  WHERE a.user_id=v_actor AND a.organization_id=p_organization AND a.resource_id=p_organization
   AND a.module_key='administration' AND a.action_key='organization_designation_changed'
   AND a.decision='allow' AND a.decision_source='platform_superadmin' AND a.reason=v_reason
   AND a.metadata->>'before_name'=p_expected_name AND a.metadata->>'after_name'=v_name
 )) THEN
  RETURN jsonb_build_object('id',p_organization,'name',v_name);
 END IF;
 IF v_current_name IS DISTINCT FROM p_expected_name
 THEN RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='40001'; END IF;

 UPDATE public.organizations SET name=v_name,updated_at=statement_timestamp() WHERE id=p_organization;
 INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,
  resource_id,decision,decision_source,reason,session_id,metadata)
 VALUES(v_actor,p_organization,'administration','organization_designation_changed','organization',
  p_organization,'allow','platform_superadmin',v_reason,v_session,
  jsonb_build_object('before_name',v_current_name,'after_name',v_name));
 RETURN jsonb_build_object('id',p_organization,'name',v_name);
END
$fn$;

CREATE FUNCTION public.p6_admin_organization_designation(p_organization uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_organization_designation.read_name(p_organization)
$fn$;
CREATE FUNCTION public.p6_admin_rename_organization(p_organization uuid,p_expected_name text,p_name text,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_organization_designation.rename_company(p_organization,p_expected_name,p_name,p_reason)
$fn$;

REVOKE ALL ON FUNCTION p6one_admin_organization_designation.require_session(),
 p6one_admin_organization_designation.governed_company(uuid),p6one_admin_organization_designation.read_name(uuid),
 p6one_admin_organization_designation.rename_company(uuid,text,text,text),public.p6_admin_organization_designation(uuid),
 public.p6_admin_rename_organization(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_organization_designation.read_name(uuid),
 p6one_admin_organization_designation.rename_company(uuid,text,text,text),public.p6_admin_organization_designation(uuid),
 public.p6_admin_rename_organization(uuid,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
