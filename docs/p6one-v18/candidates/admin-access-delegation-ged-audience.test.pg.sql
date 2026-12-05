-- Run after the project-object fixture has reconstructed the canonical delegation contract.
RESET ROLE;
CREATE SCHEMA p6one_demo_ged;
GRANT USAGE ON SCHEMA p6one_demo_ged TO authenticated;
ALTER TABLE public.platform_access_grants ADD COLUMN IF NOT EXISTS can_export boolean;
ALTER TABLE public.platform_document_catalog ADD COLUMN IF NOT EXISTS archived_at timestamptz, ADD COLUMN IF NOT EXISTS download_url text;
ALTER TABLE public.document_versions ADD COLUMN IF NOT EXISTS status text, ADD COLUMN IF NOT EXISTS classification text, ADD COLUMN IF NOT EXISTS metadata jsonb;
-- Exact deployed definitions. Rebuild the two space-only lines that contribute to pg_proc.prosrc.
DO $storage_fixture$
BEGIN
 EXECUTE replace(replace($definition$
CREATE OR REPLACE FUNCTION p6one_demo_ged.object_allowed(p_name text, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  actor uuid := auth.uid();
  parts text[];
  tenant uuid;
  document uuid;
  version_id uuid;
  bound_reference text;
  export_allowed boolean;
BEGIN
  IF actor IS NULL OR p_name IS NULL OR p_write IS NULL THEN RETURN false; END IF;
  parts := string_to_array(p_name, '/');
  IF cardinality(parts) NOT IN (3,4) OR parts[cardinality(parts)] !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
    OR parts[1] !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    OR parts[2] !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    OR (cardinality(parts)=4 AND parts[3] !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$') THEN RETURN false;
  END IF;
  tenant := parts[1]::uuid;
  document := parts[2]::uuid;
  bound_reference := 'storage://p6one-demo360-private/'||p_name;
  IF NOT EXISTS (
    SELECT FROM public.organization_members m WHERE m.organization_id=tenant AND m.user_id=actor
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at <= statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at > statement_timestamp())
  ) OR public.p6one_authorize(tenant,'documents',CASE WHEN p_write THEN 'WRITE' ELSE 'READ' END) IS NOT TRUE THEN RETURN false;
  END IF;

  -- Match download-reference/requireOrganizationAccess: explicit denial has precedence.
  SELECT coalesce(bool_or(effect='allow'),false) AND NOT coalesce(bool_or(effect='deny'),false)
  INTO export_allowed FROM (
    SELECT coalesce(to_jsonb(g)->>'effect','allow') AS effect
    FROM public.platform_access_grants g
    WHERE g.organization_id=tenant AND (g.user_id=actor OR g.employee_id=public.current_hr_employee_id(tenant))
      AND g.module_key='documents' AND g.status='active' AND g.archived_at IS NULL
      AND to_jsonb(g)->>'suspended_at' IS NULL
      AND (g.starts_at IS NULL OR g.starts_at <= statement_timestamp()) AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp())
      AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'catalogue'=ANY(g.submodule_keys))
      AND CASE WHEN jsonb_typeof(to_jsonb(g)->'action_keys')='array' AND to_jsonb(g)->'action_keys'<>'[]'::jsonb
        THEN (to_jsonb(g)->'action_keys') ? 'export' ELSE g.can_export END
  ) qualifying;
-- fixture-source-two-spaces
  IF p_name='d3600000-0000-4000-8003-000000000000/886085a3-3921-475b-9f0d-8b12394494d7/3d3e6995-c908-4890-8fae-02b2d4f718f7/restitution-orion-v2.pdf' AND actor IN ('4ddde8a0-fd6e-44fe-87bf-44dcf49a0ad2'::uuid,'e7af808c-d543-4085-9f55-9279840bb5a0'::uuid,'206336aa-ad97-4f15-ba3e-0de7cd64ab13'::uuid)
    AND EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant AND g.user_id=actor
      AND g.module_key='documents' AND g.permission_key='EXPORT' AND g.scope_key='document' AND g.scope_id='3d3e6995-c908-4890-8fae-02b2d4f718f7'::uuid
      AND g.reason='ORION_GED_V2_TEMPORARY' AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND g.ends_at>statement_timestamp())
  THEN
    IF (p_write AND actor<>'4ddde8a0-fd6e-44fe-87bf-44dcf49a0ad2'::uuid) OR public.is_platform_superadmin() THEN RETURN false; END IF;
    BEGIN
      PERFORM p6one_session_read.require_active(true);
    EXCEPTION WHEN insufficient_privilege THEN RETURN false;
    END;
    IF EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant AND g.user_id=actor
       AND g.module_key='documents' AND g.permission_key='EXPORT' AND g.effect='deny'
       AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
       AND ((g.scope_key='tenant' AND g.scope_id IS NULL)
          OR (g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id IN (document,'3d3e6995-c908-4890-8fae-02b2d4f718f7'::uuid)))))
    OR EXISTS (SELECT FROM public.platform_access_grants g WHERE g.organization_id=tenant
       AND (g.user_id=actor OR g.employee_id=public.current_hr_employee_id(tenant))
       AND g.module_key='documents' AND g.effect='deny' AND g.status='active'
       AND g.archived_at IS NULL AND g.suspended_at IS NULL AND g.starts_at<=statement_timestamp()
       AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
       AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'catalogue'=ANY(g.submodule_keys))
       AND CASE WHEN jsonb_typeof(to_jsonb(g)->'action_keys')='array' AND to_jsonb(g)->'action_keys'<>'[]'::jsonb
                THEN (to_jsonb(g)->'action_keys') ? 'export' ELSE g.can_export END)
    THEN RETURN false; END IF;
  ELSIF export_allowed IS NOT TRUE THEN RETURN false; END IF;
-- fixture-source-one-space
  IF cardinality(parts)=3 THEN
    RETURN EXISTS (SELECT FROM public.platform_document_catalog d WHERE d.id=document AND d.organization_id=tenant
      AND d.archived_at IS NULL AND btrim(d.download_url)=bound_reference);
  END IF;
  version_id := parts[3]::uuid;
  RETURN EXISTS (
    SELECT FROM public.document_versions v JOIN public.platform_document_catalog d
      ON d.id=v.document_id AND d.organization_id=v.organization_id
    WHERE v.id=version_id AND v.document_id=document AND v.organization_id=tenant AND d.archived_at IS NULL
      AND (v.status='ACTIVE' OR (p_write AND v.status IN ('DRAFT','PENDING')))
      AND v.metadata->>'privateFileReference'=bound_reference
  );
END $function$;
$definition$, '-- fixture-source-two-spaces', repeat(chr(32),2)),
 '-- fixture-source-one-space', chr(32));
END $storage_fixture$;

CREATE OR REPLACE FUNCTION public.p6_ged_exact_version_export(p_tenant uuid, p_document uuid, p_version uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT coalesce(p_tenant='d3600000-0000-4000-8003-000000000000'::uuid AND p_document='886085a3-3921-475b-9f0d-8b12394494d7'::uuid AND p_version='3d3e6995-c908-4890-8fae-02b2d4f718f7'::uuid
    AND p6one_demo_ged.object_allowed('d3600000-0000-4000-8003-000000000000/886085a3-3921-475b-9f0d-8b12394494d7/3d3e6995-c908-4890-8fae-02b2d4f718f7/restitution-orion-v2.pdf',false),false)
 $function$;

GRANT EXECUTE ON FUNCTION p6one_demo_ged.object_allowed(text,boolean),public.p6_ged_exact_version_export(uuid,uuid,uuid) TO authenticated;
INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
 VALUES ('document','Document',true) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_module_registry VALUES ('documents',true,'Documents',45) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_plan_entitlements VALUES ('40000000-0000-4000-8000-000000000001','module.documents',true) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_role_permissions (role_key,module_key,permission_key)
 VALUES ('member','documents','READ') ON CONFLICT DO NOTHING;
\ir admin-access-delegation-ged-audience.sql

\set master '70000000-0000-4000-8000-000000000951'
\set version '70000000-0000-4000-8000-000000000952'
\set other_version '70000000-0000-4000-8000-000000000953'
\set draft_version '70000000-0000-4000-8000-000000000954'
\set private_version '70000000-0000-4000-8000-000000000955'
SELECT (:'org'||'/'||:'master'||'/'||:'version'||'/synthetic.pdf') AS path,
 (:'org'||'/'||:'master'||'/'||:'other_version'||'/synthetic-neighbor.pdf') AS neighbor_path,
 (:'org'||'/'||:'master'||'/synthetic-master.pdf') AS master_path \gset
INSERT INTO public.platform_document_catalog(id,organization_id,download_url)
 VALUES(:'master',:'org','storage://p6one-demo360-private/'||:'master_path');
INSERT INTO public.document_versions(id,organization_id,document_id,status,classification,metadata) VALUES
 (:'version',:'org',:'master','ACTIVE','internal',jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||:'path')),
 (:'other_version',:'org',:'master','ACTIVE','internal',jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||:'neighbor_path')),
 (:'draft_version',:'org',:'master','DRAFT','internal',jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||:'org'||'/'||:'master'||'/'||:'draft_version'||'/draft.pdf')),
 (:'private_version',:'org',:'master','ACTIVE','confidential',jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||:'org'||'/'||:'master'||'/'||:'private_version'||'/private.pdf'));

BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'writer',
 'document',:'version')->'options' @> '[{"scope_key":"document","permission_key":"EXPORT","module_key":"documents"}]',
 'only the exact internal active document version offers bounded EXPORT');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'writer','document',:'draft_version'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'writer','document',:'private_version'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','document',:'version'),'42501');
SAVEPOINT no_documents_licence;
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=false
 WHERE plan_version_id='40000000-0000-4000-8000-000000000001' AND entitlement_key='module.documents';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'writer',
 'document',:'version')->'options'='[]'::jsonb,'an active documents entitlement is required for the offer');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''10 minutes'')',
 :'org','create',:'writer','Reject unlicensed canonical GED audience','documents','EXPORT','document',:'version'),'42501');
ROLLBACK TO no_documents_licence;
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Reviewed one-version internal document audience',
 'documents','EXPORT','document',:'version',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS document_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'writer')->'grant_ids' ? :'document_grant',
 'existing administrative list retains the exact audience grant');

SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_case(public.p6_ged_exact_version_export(:'org',:'master',:'version')
 AND p6one_demo_ged.object_allowed(:'path',false) AND NOT p6one_demo_ged.object_allowed(:'path',true)
 AND NOT p6one_demo_ged.object_allowed(:'master_path',false) AND NOT p6one_demo_ged.object_allowed(:'neighbor_path',false)
 AND NOT public.p6_ged_exact_version_export(:'outside',:'master',:'version')
 AND NOT public.p6_ged_exact_version_export(:'org',:'other_version',:'version'),
 'audience exposes one version after READ and AAL2, without write, master, sibling, or foreign access');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_case(NOT p6one_demo_ged.object_allowed(:'path',false),'weaker AAL has no audience access');
SET LOCAL fixture.aal='aal2';
SAVEPOINT parent_denied;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'writer','documents','EXPORT','document',:'master','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6_ged_exact_version_export(:'org',:'master',:'version')
 AND NOT p6one_demo_ged.object_allowed(:'path',false),'an explicit master veto applies to the version');
ROLLBACK TO parent_denied;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'document_grant','Revoke only the tested GED audience')->>'revoked_at';

SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_case(NOT public.p6_ged_exact_version_export(:'org',:'master',:'version')
 AND NOT p6one_demo_ged.object_allowed(:'path',false),'revocation removes both application and Storage access');
ROLLBACK;

\ir admin-access-delegation-ged-audience-rollback.sql
SELECT public.assert_case(NOT p6one_admin_access_delegation.supported('documents','EXPORT','document')
 AND p6one_admin_access_delegation.supported('projects','READ','portfolio'),
 'rollback restores the original catalogue and preserves existing scope');
\echo ADMIN_GED_AUDIENCE_CANONICAL_PASS
