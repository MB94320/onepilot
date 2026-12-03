\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA p6one_admin_membership;
CREATE FUNCTION p6one_admin_membership.require_authority(p_tenant uuid)
RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2'
 OR p_tenant::text IS DISTINCT FROM current_setting('fixture.allowed_tenant',true)
 OR current_setting('fixture.session',true) IS DISTINCT FROM 'active'
 THEN RAISE EXCEPTION 'DENIED' USING ERRCODE='42501'; END IF;
 RETURN current_setting('fixture.role',true);
END
$$;
CREATE FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('allowed',
  $1::text=current_setting('fixture.allowed_tenant',true)
  AND $2='pilotage' AND $3='READ' AND $4='accès & partage' AND $5 IS NULL
  AND current_setting('fixture.pilotage_access',true)='allow');
$$;
CREATE TABLE public.platform_access_grants (
 id uuid PRIMARY KEY,organization_id uuid,module_key text,created_at timestamptz,user_id uuid,
 granted_by uuid,employee_id uuid,external_name text,external_email text,submodule_keys text[],
 permission_matrix jsonb,access_level text,can_export boolean,can_share boolean,status text,
 starts_at timestamptz,ends_at timestamptz,archived_at timestamptz,effect text,justification text
);
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.platform_access_grants TO authenticated;
INSERT INTO public.platform_access_grants (id,organization_id,module_key,created_at,access_level,granted_by) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','pilotage','2026-03-03T00:00:00Z','view','20000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','pilotage','2026-03-03T00:00:00Z','edit',NULL),
 ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','finance','2026-03-03T00:00:00Z','edit',NULL),
 ('30000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002','pilotage','2026-03-03T00:00:00Z','edit',NULL);

\ir pilotage-access-registry-projection.sql
SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.role='tenant_admin';
SET fixture.session='active';
SET fixture.pilotage_access='allow';
SET fixture.allowed_tenant='10000000-0000-0000-0000-000000000001';
DO $test$
DECLARE
 tenant CONSTANT uuid := '10000000-0000-0000-0000-000000000001';
 outside_tenant CONSTANT uuid := '10000000-0000-0000-0000-000000000002';
 empty_tenant CONSTANT uuid := '10000000-0000-0000-0000-000000000003';
 result jsonb;
BEGIN
 IF EXISTS (SELECT FROM public.platform_access_grants) THEN RAISE EXCEPTION 'Direct RLS opened'; END IF;
 result := public.p6_pilotage_access_registry_projection(tenant);
 IF jsonb_array_length(result->'rules')<>2 OR result->>'scope' IS DISTINCT FROM 'tenant_pilotage'
 OR result->'complete' IS DISTINCT FROM 'true'::jsonb
 OR result#>>'{rules,0,id}' IS DISTINCT FROM '30000000-0000-0000-0000-000000000001'
 OR EXISTS (SELECT FROM jsonb_array_elements(result->'rules') r WHERE r->>'module_key'<>'pilotage'
   OR r ? 'created_at' OR r ? 'granted_by' OR r ? 'organization_id' OR r ? 'user_id')
 THEN RAISE EXCEPTION 'Unexpected projection or ordering'; END IF;
 result := public.p6_pilotage_access_registry_projection(tenant,1);
 IF jsonb_array_length(result->'rules')<>1 OR result->'complete' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Incomplete projection reported as complete'; END IF;
 BEGIN
   PERFORM public.p6_pilotage_access_registry_projection(outside_tenant);
   RAISE EXCEPTION 'Cross tenant accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6_pilotage_access_registry_projection(tenant,1001);
   RAISE EXCEPTION 'Unbounded page accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.role','member',true);
 BEGIN
   PERFORM public.p6_pilotage_access_registry_projection(tenant);
   RAISE EXCEPTION 'Ordinary member accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.role','tenant_owner',true);
 PERFORM set_config('fixture.pilotage_access','deny',true);
 BEGIN
   PERFORM public.p6_pilotage_access_registry_projection(tenant);
   RAISE EXCEPTION 'Canonical veto ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.pilotage_access','allow',true);
 PERFORM set_config('fixture.allowed_tenant',empty_tenant::text,true);
 result := public.p6_pilotage_access_registry_projection(empty_tenant);
 IF result->'rules' IS DISTINCT FROM '[]'::jsonb OR result->'complete' IS DISTINCT FROM 'true'::jsonb
 THEN RAISE EXCEPTION 'Authorized empty not recognized'; END IF;
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
   PERFORM public.p6_pilotage_access_registry_projection(empty_tenant);
   RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','expired',true);
 BEGIN
   PERFORM public.p6_pilotage_access_registry_projection(empty_tenant);
   RAISE EXCEPTION 'Inactive session accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$test$;
RESET ROLE;

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_pilotage_access_registry_projection(uuid,integer)','execute')
 OR has_function_privilege('service_role','public.p6_pilotage_access_registry_projection(uuid,integer)','execute')
 OR NOT has_function_privilege('authenticated','public.p6_pilotage_access_registry_projection(uuid,integer)','execute')
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.platform_access_grants'::regclass AND relrowsecurity)
 THEN RAISE EXCEPTION 'Unexpected EXECUTE or RLS'; END IF;
END $$;
\ir pilotage-access-registry-projection-rollback.sql
DO $$
BEGIN
 IF to_regprocedure('public.p6_pilotage_access_registry_projection(uuid,integer)') IS NOT NULL
 OR (SELECT count(*) FROM public.platform_access_grants)<>4
 THEN RAISE EXCEPTION 'Rollback did not preserve stores'; END IF;
END $$;
SELECT 'PILOTAGE_ACCESS_REGISTRY_PROJECTION_ISOLATED_PASS';
