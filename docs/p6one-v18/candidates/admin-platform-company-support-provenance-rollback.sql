-- Restore the preceding private guards. Preserve companies, memberships, and mandate audit.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS(
  SELECT FROM (VALUES
   ('p6one_admin_organization_designation.synthetic_company_creator(uuid)','fee1ac65286a2504eb0815c41dfa0825'),
   ('p6one_admin_organization_designation.governed_company(uuid)','fccd9f315372ca9240d3cf55406c4a27'),
   ('p6one_admin_support_mandate.require_party(uuid,text)','7418e411d3e518d44dbbd448fea31b62')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.body_hash OR p.proowner<>current_user::regrole
 ) THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SUPPORT_PROVENANCE_ROLLBACK_DRIFT'; END IF;
END
$preflight$;
CREATE OR REPLACE FUNCTION p6one_admin_organization_designation.governed_company(p_organization uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT auth.jwt()->>'iss' IS NOT DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
    AND auth.jwt()->>'role' IS NOT DISTINCT FROM 'authenticated'
    AND EXISTS (
  SELECT FROM public.organizations o JOIN public.authorization_audit_logs a ON a.organization_id=o.id
  WHERE o.id=p_organization AND o.type='company'
   AND a.resource_id=o.id AND a.user_id=auth.uid() AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
   AND a.module_key='administration' AND a.action_key='organization_created'
   AND a.resource_type='organization' AND a.decision='allow' AND a.decision_source='platform_superadmin'
   AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
   AND (
    (a.metadata->>'provisioning_scope'='synthetic_demo' AND a.metadata->>'project_ref'='rstazhtzkfftspusooqc'
       AND a.target_user_id<>a.user_id AND a.metadata->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    OR (NOT (a.metadata ?| ARRAY['provisioning_scope','project_ref'])
       AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$' AND a.metadata->>'slug'=o.slug)
   )
 )
$fn$;

CREATE OR REPLACE FUNCTION p6one_admin_support_mandate.require_party(p_tenant uuid,p_party text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE v_actor uuid:=auth.uid(); v_session uuid;
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1' OR p_tenant IS NULL
 THEN RAISE EXCEPTION 'SUPPORT_DEMO_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_party='platform' THEN
  v_session:=p6one_admin_organization_designation.require_session();
  IF NOT p6one_admin_organization_designation.governed_company(p_tenant)
  THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 ELSIF p_party='owner' THEN
  IF v_actor IS NULL OR public.is_platform_superadmin() IS NOT FALSE
   OR p6one_admin_membership.require_authority(p_tenant) IS DISTINCT FROM 'tenant_owner'
  THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
  v_session:=p6one_session_read.require_active(true);
  IF v_session IS NULL OR NOT EXISTS(SELECT FROM public.organizations o JOIN public.organization_members m
   ON m.organization_id=o.id AND m.user_id=o.owner_user_id
   WHERE o.id=p_tenant AND o.owner_user_id=v_actor AND o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
    AND m.role='owner' AND m.status='active' AND m.starts_at<=statement_timestamp() AND m.revoked_at IS NULL
    AND m.suspended_at IS NULL AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp()))
  THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 ELSE RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';
 END IF;
 RETURN v_session;
END
$fn$;

DROP FUNCTION p6one_admin_organization_designation.synthetic_company_creator(uuid);
DO $verify$
BEGIN
 IF EXISTS(
  SELECT FROM (VALUES
   ('p6one_admin_organization_designation.governed_company(uuid)','33c372cbf9271c1be9a90f54f9c059b3'),
   ('p6one_admin_support_mandate.require_party(uuid,text)','b4e2498dad29accc5b2d96551bec202d')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SUPPORT_PROVENANCE_ROLLBACK_RESULT_DRIFT'; END IF;
END
$verify$;
NOTIFY pgrst,'reload schema';
COMMIT;
