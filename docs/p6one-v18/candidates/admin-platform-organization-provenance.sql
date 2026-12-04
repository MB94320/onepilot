-- Recognize synthetic DEMO provisioning from server-written audit evidence.
-- Keep the existing provisioning form and QA slug restriction in place.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE
 v_create regprocedure:=to_regprocedure('p6one_admin_organization_create.create_company(uuid,text,text,uuid,text)');
 v_guard regprocedure:=to_regprocedure('p6one_admin_organization_designation.governed_company(uuid)');
 v_registry regprocedure:=to_regprocedure('p6one_admin_platform_organization_registry.read_page(integer,text,text)');
 v_definition text;
 v_creation_audit constant text:=$old$jsonb_build_object('slug',v_slug,'first_role','owner','type','company')$old$;
 v_creation_provenance constant text:=$new$jsonb_build_object('slug',v_slug,'first_role','owner','type','company',
      'provisioning_scope','synthetic_demo','project_ref','rstazhtzkfftspusooqc')$new$;
 v_old_registry constant text:=$old$) OR (o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$' AND EXISTS(
    SELECT FROM public.authorization_audit_logs a
    WHERE a.organization_id=o.id AND a.resource_id=o.id AND a.user_id=v_actor
      AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
      AND a.module_key='administration' AND a.action_key='organization_created'
      AND a.resource_type='organization' AND a.decision='allow' AND a.decision_source='platform_superadmin'
      AND a.metadata->>'slug'=o.slug AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
   ))$old$;
 v_new_registry constant text:=$new$) OR p6one_admin_organization_designation.governed_company(o.id)$new$;
BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 OR (SELECT count(*) FROM pg_proc WHERE oid IN (v_create,v_guard,v_registry) AND proowner=current_user::regrole)<>3
 OR EXISTS (
  SELECT FROM (VALUES (v_create,'7e157b15efdda01a95652cf3f10e83ca',true),
                    (v_guard,'aab1a3d7d2f5f3d076402c5a985f811f',false),
                    (v_registry,'399d9ef294ff9805e1137a5b1415e6c1',true)) baseline(oid,body_hash,definer)
  LEFT JOIN pg_proc p ON p.oid=baseline.oid
  WHERE md5(p.prosrc) IS DISTINCT FROM baseline.body_hash OR p.prosecdef IS DISTINCT FROM baseline.definer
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
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_PROVENANCE_BASELINE_DRIFT'; END IF;

 v_definition:=pg_get_functiondef(v_create);
 IF cardinality(string_to_array(v_definition,v_creation_audit)) IS DISTINCT FROM 2
 OR cardinality(string_to_array(v_definition,' v_session := p6one_session_read.require_active(true);')) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_PROVENANCE_CREATE_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(replace(v_definition,v_creation_audit,v_creation_provenance),
  ' v_session := p6one_session_read.require_active(true);',
  $new$ IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
    OR auth.jwt()->>'role' IS DISTINCT FROM 'authenticated'
 THEN RAISE EXCEPTION 'FOUNDER_DEMO_REQUIRED' USING ERRCODE='42501'; END IF;
 v_session := p6one_session_read.require_active(true);$new$);

 v_definition:=pg_get_functiondef(v_registry);
 IF cardinality(string_to_array(v_definition,v_old_registry)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_PROVENANCE_REGISTRY_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_old_registry,v_new_registry);
END
$patch$;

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
DO $verify$
BEGIN
 IF EXISTS(
  SELECT FROM (VALUES
   ('p6one_admin_organization_create.create_company(uuid,text,text,uuid,text)','9b72565ec36ed35ff14fd491c2b149c5'),
   ('p6one_admin_organization_designation.governed_company(uuid)','33c372cbf9271c1be9a90f54f9c059b3'),
   ('p6one_admin_platform_organization_registry.read_page(integer,text,text)','9ede56f063a60cdd8630185b9ff7d5e4')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(expected.signature)
  WHERE md5(p.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PLATFORM_COMPANY_PROVENANCE_RESULT_DRIFT'; END IF;
END
$verify$;
NOTIFY pgrst,'reload schema';
COMMIT;
