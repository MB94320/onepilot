-- Use the same private DEMO company provenance for platform actions and the owner's support mandate.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regprocedure('p6one_admin_organization_designation.synthetic_company_creator(uuid)') IS NOT NULL
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 OR EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_organization_designation.governed_company(uuid)','33c372cbf9271c1be9a90f54f9c059b3'),
   ('p6one_admin_support_mandate.require_party(uuid,text)','b4e2498dad29accc5b2d96551bec202d')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.body_hash OR p.proowner<>current_user::regrole OR p.prosecdef
 )
 OR (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.authorization_audit_logs')) IS DISTINCT FROM true
 OR EXISTS (SELECT FROM pg_policy WHERE polrelid=to_regclass('public.authorization_audit_logs'))
 OR EXISTS (
  SELECT FROM pg_roles caller CROSS JOIN pg_class audit JOIN pg_roles privileged
   ON privileged.oid=audit.relowner OR privileged.rolbypassrls OR privileged.rolsuper
  WHERE caller.rolname IN ('anon','authenticated') AND audit.oid=to_regclass('public.authorization_audit_logs')
   AND (caller.oid=privileged.oid OR pg_has_role(caller.oid,privileged.oid,'SET')
        OR pg_has_role(caller.oid,privileged.oid,'USAGE'))
 )
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SUPPORT_PROVENANCE_BASELINE_DRIFT'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_organization_designation.synthetic_company_creator(p_organization uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT (array_agg(DISTINCT a.user_id))[1]
 FROM public.organizations o JOIN public.authorization_audit_logs a ON a.organization_id=o.id
 WHERE auth.jwt()->>'iss' IS NOT DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
   AND auth.jwt()->>'role' IS NOT DISTINCT FROM 'authenticated'
   AND o.id=p_organization AND o.type='company'
   AND a.resource_id=o.id AND a.user_id IS NOT NULL AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
   AND a.module_key='administration' AND a.action_key='organization_created'
   AND a.resource_type='organization' AND a.decision='allow' AND a.decision_source='platform_superadmin'
   AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
   AND (
    (a.metadata->>'provisioning_scope'='synthetic_demo' AND a.metadata->>'project_ref'='rstazhtzkfftspusooqc'
       AND a.target_user_id<>a.user_id AND a.metadata->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    OR (NOT (a.metadata ?| ARRAY['provisioning_scope','project_ref'])
       AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$' AND a.metadata->>'slug'=o.slug)
   )
 HAVING count(DISTINCT a.user_id)=1
$fn$;
REVOKE ALL ON FUNCTION p6one_admin_organization_designation.synthetic_company_creator(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION p6one_admin_organization_designation.governed_company(p_organization uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT coalesce(p6one_admin_organization_designation.synthetic_company_creator(p_organization)=auth.uid(),false)
$fn$;

DO $patch$
DECLARE
 v_definition text:=pg_get_functiondef('p6one_admin_support_mandate.require_party(uuid,text)'::regprocedure);
 v_old constant text:=$old$ IF v_session IS NULL OR NOT EXISTS(SELECT FROM public.organizations o JOIN public.organization_members m
   ON m.organization_id=o.id AND m.user_id=o.owner_user_id
   WHERE o.id=p_tenant AND o.owner_user_id=v_actor AND o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'$old$;
 v_new constant text:=$new$ IF v_session IS NULL
   OR p6one_admin_organization_designation.synthetic_company_creator(p_tenant) IS NULL
   OR NOT EXISTS(SELECT FROM public.organizations o JOIN public.organization_members m
   ON m.organization_id=o.id AND m.user_id=o.owner_user_id
   WHERE o.id=p_tenant AND o.owner_user_id=v_actor AND o.type='company'$new$;
BEGIN
 IF cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SUPPORT_PROVENANCE_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
END
$patch$;
DO $verify$
BEGIN
 IF EXISTS(
  SELECT FROM (VALUES
   ('p6one_admin_organization_designation.synthetic_company_creator(uuid)','fee1ac65286a2504eb0815c41dfa0825'),
   ('p6one_admin_organization_designation.governed_company(uuid)','fccd9f315372ca9240d3cf55406c4a27'),
   ('p6one_admin_support_mandate.require_party(uuid,text)','7418e411d3e518d44dbbd448fea31b62')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_SUPPORT_PROVENANCE_RESULT_DRIFT'; END IF;
END
$verify$;
NOTIFY pgrst,'reload schema';
COMMIT;
