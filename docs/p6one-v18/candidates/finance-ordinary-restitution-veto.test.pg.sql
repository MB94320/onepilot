\set ON_ERROR_STOP on
-- Run only against an empty disposable postgres:17.6 database.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_finance_period;
CREATE SCHEMA p6one_session_read;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
RETURN nullif(current_setting('fixture.uid',true),'')::uuid;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE
RETURN p_tenant = '00000000-0000-4000-8000-000000000001'::uuid;
CREATE FUNCTION public.current_hr_employee_id(p_tenant uuid) RETURNS uuid LANGUAGE sql STABLE
RETURN '00000000-0000-4000-8000-000000000003'::uuid;
CREATE FUNCTION p6one_session_read.require_active(p_self boolean) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF current_setting('fixture.active', true) IS DISTINCT FROM 'yes' THEN
  RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END
$$;
CREATE TABLE public.canonical_access_grants (
 organization_id uuid, user_id uuid, module_key text, permission_key text, effect text, scope_key text, scope_id uuid,
 revoked_at timestamptz, starts_at timestamptz, ends_at timestamptz
);
CREATE TABLE public.platform_access_grants (
 organization_id uuid, user_id uuid, employee_id uuid, module_key text, effect text, status text,
 suspended_at timestamptz, archived_at timestamptz, starts_at timestamptz, ends_at timestamptz,
 submodule_keys text[], action_keys text[], can_export boolean
);
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
\ir finance-ordinary-restitution-veto.sql

DO $proof$
DECLARE
 tenant uuid := '00000000-0000-4000-8000-000000000001';
 actor uuid := '00000000-0000-4000-8000-000000000002';
 employee uuid := '00000000-0000-4000-8000-000000000003';
 project uuid := '00000000-0000-4000-8000-000000000004';
 neighbor uuid := '00000000-0000-4000-8000-000000000005';
 contract uuid := '00000000-0000-4000-8000-000000000006';
 other_tenant uuid := '00000000-0000-4000-8000-000000000007';
 items jsonb := jsonb_build_array(jsonb_build_object('scope','project','id',project),
                                 jsonb_build_object('scope','contract','id',contract));
BEGIN
 IF has_function_privilege('authenticated','p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb)','EXECUTE')
    OR has_function_privilege('anon','p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb)','EXECUTE')
    OR has_function_privilege('service_role','p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb)','EXECUTE') THEN
   RAISE EXCEPTION 'Predicate became a role capability';
 END IF;
 PERFORM set_config('fixture.uid',actor::text,true);
 PERFORM set_config('fixture.active','yes',true);
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Absence of an EXPORT role or grant fabricated a veto';
 END IF;

 INSERT INTO public.canonical_access_grants VALUES
   (other_tenant,actor,'finance','EXPORT','deny','project',project,NULL,now(),NULL),
   (tenant,actor,'finance','EXPORT','deny','project',neighbor,NULL,now(),NULL),
   (tenant,actor,'finance','EXPORT','deny','contract',contract,now(),now(),NULL),
   (tenant,actor,'finance','EXPORT','deny','project',project,NULL,now()+interval '1 hour',NULL),
   (tenant,actor,'finance','EXPORT','deny','project',project,NULL,now()-interval '2 hours',now()-interval '1 hour'),
   (tenant,actor,'finance','EXPORT','allow','project',project,NULL,now(),NULL);
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Unrelated, inactive or non-denial grant affected verdict';
 END IF;
 INSERT INTO public.canonical_access_grants VALUES
   (tenant,actor,'finance','EXPORT','deny','contract',contract,NULL,now(),NULL);
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'Explicit contract denial was ignored without baseline EXPORT permission';
 END IF;
 UPDATE public.canonical_access_grants SET scope_key='tenant',scope_id=NULL WHERE scope_id=contract AND revoked_at IS NULL;
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'Tenant wildcard denial was ignored';
 END IF;
 UPDATE public.canonical_access_grants SET scope_key='project' WHERE scope_key='tenant';
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'Project wildcard denial was ignored';
 END IF;
 UPDATE public.canonical_access_grants SET revoked_at=now() WHERE scope_id IS NULL;

 INSERT INTO public.platform_access_grants VALUES
   (tenant,NULL,employee,'finance','deny','active',NULL,NULL,now(),NULL,ARRAY['finance.billing'],ARRAY['view'],false),
   (tenant,NULL,employee,'finance','deny','active',NULL,NULL,now(),NULL,ARRAY['finance.margins'],ARRAY['export'],false),
   (tenant,NULL,employee,'finance','deny','active',now(),NULL,now(),NULL,ARRAY['finance.billing'],ARRAY['export'],false);
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Unrelated action or submodule, or suspended grant affected verdict';
 END IF;
 INSERT INTO public.platform_access_grants VALUES
   (tenant,NULL,employee,'finance','deny','active',NULL,NULL,now(),NULL,ARRAY[]::text[],ARRAY[]::text[],false);
 IF p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items) IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'Wildcard platform denial ignored when can_export=false';
 END IF;

 BEGIN
  PERFORM p6one_finance_period.ordinary_restitution_veto(other_tenant,'finance.billing',items);
  RAISE EXCEPTION 'Unexpected tenant accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',jsonb_build_array());
  RAISE EXCEPTION 'Missing target scopes accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

 PERFORM set_config('fixture.active','no',true);
 BEGIN
  PERFORM p6one_finance_period.ordinary_restitution_veto(tenant,'finance.billing',items);
  RAISE EXCEPTION 'Inactive session ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: owner-only veto, denial without role EXPORT, exact scope and wildcards, tenant, active session';
END
$proof$;

\ir finance-ordinary-restitution-veto-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb)') IS NOT NULL THEN
  RAISE EXCEPTION 'Rollback did not remove the predicate';
 END IF;
END
$proof$;
