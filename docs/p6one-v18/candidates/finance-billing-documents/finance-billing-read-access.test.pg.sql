\set ON_ERROR_STOP on
CREATE SCHEMA p6one_finance_period;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE SCHEMA auth;
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
  $$ SELECT '10000000-0000-4000-8000-000000000001'::uuid $$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql AS
  $$ SELECT NULL::uuid $$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql AS
  $$ SELECT coalesce(current_setting('fixture.founder',true)='true',false) $$;
CREATE FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid)
RETURNS jsonb LANGUAGE sql AS
  $$ SELECT CASE WHEN $1='20000000-0000-4000-8000-000000000001' AND $2='finance'
    AND $3='READ' AND $4='finance.billing' THEN '{"source":"founder_demo_tenant"}'::jsonb END $$;
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text) RETURNS boolean LANGUAGE sql AS
  $$ SELECT coalesce(current_setting('fixture.module_excluded',true)='true',false) $$;
CREATE TABLE public.platform_access_grants (
  organization_id uuid, user_id uuid, employee_id uuid, module_key text DEFAULT 'finance',
  submodule_keys text[], action_keys text[], status text DEFAULT 'active', effect text DEFAULT 'allow',
  access_level text DEFAULT 'view', permission_matrix jsonb, archived_at timestamptz, suspended_at timestamptz,
  starts_at timestamptz DEFAULT now()-interval '1 minute', ends_at timestamptz
);

-- The exact scope body on DEMO, SHA verified by the migration precondition.
CREATE FUNCTION p6one_finance_period.scope_allowed(p_org uuid,p_scope text,p_action text)
RETURNS boolean LANGUAGE sql SET search_path=pg_catalog AS $body$
 WITH matching AS (
  SELECT g.effect, g.submodule_keys,
         lower(btrim(coalesce(
           CASE jsonb_typeof(entry.value) WHEN 'string' THEN entry.value #>> '{}' WHEN 'object' THEN entry.value->>'level' END,
           g.access_level))) AS access_level
  FROM public.platform_access_grants g
  LEFT JOIN LATERAL (
   SELECT value FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix)='object' THEN g.permission_matrix ELSE '{}'::jsonb END)
   WHERE lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g'))=p_scope
   ORDER BY key LIMIT 1
  ) entry ON true
  WHERE g.organization_id=p_org AND g.module_key='finance'
    AND (g.user_id=auth.uid() OR g.employee_id=public.current_hr_employee_id(p_org))
    AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
      SELECT FROM unnest(g.submodule_keys) key WHERE lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g'))=p_scope))
    AND EXISTS (SELECT FROM unnest(g.action_keys) action WHERE lower(btrim(action))=p_action)
    AND g.status='active' AND g.suspended_at IS NULL AND g.archived_at IS NULL
    AND g.starts_at<=clock_timestamp() AND (g.ends_at IS NULL OR g.ends_at>clock_timestamp())
 )
 SELECT CASE WHEN p6one_admin_invite_claim.module_excluded(p_org,auth.uid(),'finance') THEN false
 WHEN public.is_platform_superadmin() THEN
   coalesce(public.p6one_authorization_decision(p_org,'finance',
     CASE p_action WHEN 'view' THEN 'READ' WHEN 'create' THEN 'WRITE' WHEN 'edit' THEN 'WRITE' END,
     p_scope,NULL)->>'source' = 'founder_demo_tenant',false)
 ELSE NOT coalesce(bool_or(effect='deny'),false) AND coalesce(bool_or(
    effect='allow' AND access_level IN ('edit','admin') AND cardinality(submodule_keys)>0
    AND NOT EXISTS (SELECT FROM unnest(submodule_keys) key WHERE
      coalesce(lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g')),'') NOT IN ('finance.margins','finance.billing'))),false)
 END FROM matching;
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.scope_allowed(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION pg_temp.assert_eq(checked boolean, expected boolean, label text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 IF checked IS DISTINCT FROM expected THEN RAISE EXCEPTION '%: expected %, got %',label,expected,checked; END IF;
END
$$;
\set tenant '20000000-0000-4000-8000-000000000001'
\set other '20000000-0000-4000-8000-000000000002'
INSERT INTO public.platform_access_grants
 (organization_id,user_id,submodule_keys,action_keys)
 VALUES (:'tenant',auth.uid(),ARRAY['finance.billing'],ARRAY['view','edit','create','export']),
        (:'tenant',auth.uid(),ARRAY['finance.margins'],ARRAY['view']);
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'predecessor reproduces refusal');

\ir finance-billing-read-access.sql
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),true,'exact view granted');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','create'),false,'view cannot create');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','edit'),false,'view cannot edit');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','export'),false,'guard export unchanged');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.margins','view'),false,'view change is billing-only');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'other','finance.billing','view'),false,'cross-tenant refused');
SET fixture.module_excluded='true';
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'partial invitation veto');
SET fixture.module_excluded='false';
UPDATE public.platform_access_grants SET ends_at=now()-interval '1 second' WHERE submodule_keys=ARRAY['finance.billing'];
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'expired refusal');
UPDATE public.platform_access_grants SET ends_at=NULL, submodule_keys=ARRAY['finance.billing','finance.cash'] WHERE submodule_keys=ARRAY['finance.billing'];
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'mixed scope refusal');
UPDATE public.platform_access_grants SET submodule_keys=ARRAY[]::text[] WHERE submodule_keys=ARRAY['finance.billing','finance.cash'];
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'tenant-wide allowance still insufficient');
UPDATE public.platform_access_grants SET submodule_keys=ARRAY['finance.billing'] WHERE submodule_keys=ARRAY[]::text[];
INSERT INTO public.platform_access_grants
 (organization_id,user_id,submodule_keys,action_keys,effect)
 VALUES (:'tenant',auth.uid(),ARRAY[]::text[],ARRAY['view'],'deny');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'tenant-wide explicit deny takes precedence');
DELETE FROM public.platform_access_grants WHERE effect='deny';
UPDATE public.platform_access_grants SET access_level='edit' WHERE submodule_keys=ARRAY['finance.billing'];
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','edit'),true,'existing edit unchanged');
SET fixture.founder='true';
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),true,'Founder explicit context unchanged');
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'other','finance.billing','view'),false,'Founder still bounded to permitted context');
SET fixture.founder='false';
SELECT pg_temp.assert_eq(has_function_privilege('authenticated','p6one_finance_period.scope_allowed(uuid,text,text)','EXECUTE'),false,'private ACL unchanged');
UPDATE public.platform_access_grants SET access_level='view' WHERE submodule_keys=ARRAY['finance.billing'];

\ir finance-billing-read-access-rollback.sql
SELECT pg_temp.assert_eq(p6one_finance_period.scope_allowed(:'tenant','finance.billing','view'),false,'rollback restores predecessor');
SELECT pg_temp.assert_eq(exists (SELECT FROM public.platform_access_grants WHERE access_level='view' AND submodule_keys=ARRAY['finance.billing']),true,'rollback preserves grants');
SELECT 'FIN_BILLING_EXACT_VIEW_ROLLBACK_PASS';
