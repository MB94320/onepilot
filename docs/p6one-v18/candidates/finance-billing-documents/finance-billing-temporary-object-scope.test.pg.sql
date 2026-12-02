\set ON_ERROR_STOP on
-- Run only against an empty disposable PostgreSQL instance.
\ir ../../../../tests/business-completion/billing-document-issue.pg.sql

\ir ../demo-finance-period-recipe-isolation.fixture.sql
\ir ../demo-finance-period-recipe-isolation.sql
CREATE SCHEMA p6one_demo_finance_recipe;
CREATE TABLE p6one_demo_finance_recipe.grant_batches (
 id uuid PRIMARY KEY,case_key text,organization_id uuid,user_id uuid,starts_at timestamptz,ends_at timestamptz,
 platform_ids uuid[],revoked_at timestamptz
);
CREATE TABLE public.platform_subscriptions (organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements (plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_role_permissions (role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_access_grants (
 organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz
);
CREATE FUNCTION public.p6_finance_period_command(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.p6_finance_period_command(uuid) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT null::uuid $$;
CREATE OR REPLACE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE
 AS $$ SELECT CASE WHEN auth.uid()='10000000-0000-0000-0000-000000000012' THEN 'member' ELSE 'tenant_owner' END $$;
CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(org uuid, scope text, cmd text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT scope='finance.billing' AND cmd IN ('create','edit','export') AND public.is_organization_member(org)
   AND current_setting('p6one.test_exact_scope',true)='yes' $$;
DROP FUNCTION public.p6one_authorize(uuid,text,text,text,uuid);
\ir canonical-authorization.fixture.sql
\ir finance-billing-object-scope.sql
\if :period_exposed
 GRANT EXECUTE ON FUNCTION public.p6_finance_period_command(uuid) TO authenticated;
\endif
\ir finance-billing-temporary-object-scope.sql

BEGIN;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000012');
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000009',true,'active');
INSERT INTO public.canonical_plan_entitlements
 SELECT '10000000-0000-0000-0000-000000000009','module.'||modules.name,true
 FROM unnest(ARRAY['finance','commerce','projects']) modules(name);
INSERT INTO public.canonical_role_permissions
 SELECT roles.name,modules.name,permissions.name
 FROM unnest(ARRAY['finance','commerce','projects']) modules(name)
 CROSS JOIN unnest(ARRAY['READ','WRITE','APPROVE','EXPORT']) permissions(name)
 CROSS JOIN unnest(ARRAY['tenant_owner','member']) roles(name)
 WHERE roles.name='tenant_owner' OR permissions.name IN ('READ','WRITE');
INSERT INTO public.project_projects (id,organization_id,currency,source_snapshot,code) VALUES
 ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR','{"third_party_id":"10000000-0000-0000-0000-000000000021"}','PRJ-2026-001'),
 ('10000000-0000-0000-0000-000000000072','10000000-0000-0000-0000-000000000001','EUR','{"third_party_id":"10000000-0000-0000-0000-000000000021"}','PRJ-2026-002');
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
SET LOCAL p6one.test_customer_read='yes';
DO $test$
DECLARE
 v_owner uuid:=auth.uid();
 v_writer uuid:='10000000-0000-0000-0000-000000000012';
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_client uuid:='10000000-0000-0000-0000-000000000021';
 v_project uuid:='10000000-0000-0000-0000-000000000071';
 v_other_project uuid:='10000000-0000-0000-0000-000000000072';
 v_input jsonb:='{"kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"projectId":"10000000-0000-0000-0000-000000000071","description":"Une journée","quantity":"1","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_outside uuid;
 v_draft uuid;
 v_writer_draft uuid;
 v_now timestamptz:=statement_timestamp();
BEGIN
 INSERT INTO public.canonical_access_grants
  SELECT v_tenant,actors.id,'projects','READ','project',NULL,'allow',v_now-interval '1 minute',NULL,NULL
  FROM unnest(ARRAY[v_owner,v_writer]) actors(id);
 INSERT INTO public.platform_access_grants VALUES
  (gen_random_uuid(),v_tenant,v_owner,NULL,'finance','allow','active',NULL,NULL,v_now-interval '1 hour',v_now+interval '1 hour',
    ARRAY['finance.billing'],'Ordinary time-limited grant');
 v_outside:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,jsonb_set(v_input,'{lines,0,projectId}',to_jsonb(v_other_project)))->>'id')::uuid;
 IF public.p6one_billing_document_draft_get(v_tenant,v_outside)#>>'{lines,0,projectId}' IS DISTINCT FROM v_other_project::text
 THEN RAISE EXCEPTION 'Ordinary scope changed'; END IF;

 WITH batches AS MATERIALIZED (
  SELECT gen_random_uuid() batch_id,actor_id,case_key,gen_random_uuid() platform_id
  FROM (VALUES(v_owner,'orion-owner'),(v_writer,'asteria-writer')) actor(actor_id,case_key)
 ), grants AS (
  INSERT INTO public.platform_access_grants
  SELECT platform_id,v_tenant,actor_id,NULL,'finance','allow','active',NULL,NULL,v_now-interval '1 minute',
    v_now+interval '1 hour',ARRAY['finance.billing'],'Temporary DEMO Finance recipe '||batch_id::text
  FROM batches RETURNING id
 )
 INSERT INTO p6one_demo_finance_recipe.grant_batches
 SELECT batch_id,case_key,v_tenant,actor_id,v_now-interval '1 minute',v_now+interval '1 hour',ARRAY[platform_id],NULL
 FROM batches JOIN grants ON grants.id=batches.platform_id;
 INSERT INTO public.canonical_access_grants
  SELECT v_tenant,actors.id,'finance',permissions.name,objects.kind,objects.id,'allow',v_now-interval '1 minute',v_now+interval '1 hour',NULL
  FROM unnest(ARRAY[v_owner,v_writer]) actors(id)
  CROSS JOIN unnest(ARRAY['READ','WRITE']) permissions(name)
  CROSS JOIN (VALUES('client',v_client),('project',v_project)) objects(kind,id);
 v_draft:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 BEGIN
  PERFORM public.p6one_billing_document_draft_get(v_tenant,v_outside);
  RAISE EXCEPTION 'Out-of-scope persisted draft readable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_draft_save(v_tenant,v_outside,1,v_input);
  RAISE EXCEPTION 'Out-of-scope draft removable from original scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,jsonb_set(v_input,'{lines,0,projectId}',to_jsonb(v_other_project)));
  RAISE EXCEPTION 'Out-of-scope project accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('p6one.test_actor',v_writer::text,true);
 v_writer_draft:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 IF public.p6one_billing_document_bl_issue_state(v_tenant,v_writer_draft)->'canIssue' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Writer capability elevated to approval'; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_writer_draft,1);
  RAISE EXCEPTION 'Writer issued a BL';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_actor',v_owner::text,true);

 INSERT INTO public.canonical_access_grants VALUES
  (v_tenant,v_owner,'finance','APPROVE','project',v_project,'deny',v_now-interval '1 minute',NULL,NULL);
 IF public.p6one_billing_document_bl_issue_state(v_tenant,v_draft)->'canIssue' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Scoped approval deny ignored'; END IF;
 DELETE FROM public.canonical_access_grants WHERE permission_key='APPROVE';
 IF public.p6one_billing_document_bl_issue_state(v_tenant,v_draft)->'canIssue' IS DISTINCT FROM 'true'::jsonb
    OR (public.p6one_billing_document_issue_bl(v_tenant,v_draft,1)->>'reference') !~ '^BL-[0-9]{4}-001$'
 THEN RAISE EXCEPTION 'Existing approval role failed without a new approval grant'; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_bl_snapshot(v_tenant,v_draft);
  RAISE EXCEPTION 'Export allowed without exact scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO public.canonical_access_grants
  SELECT v_tenant,v_owner,'finance','EXPORT',objects.kind,objects.id,'allow',v_now-interval '1 minute',NULL,NULL
  FROM (VALUES('client',v_client),('project',v_project)) objects(kind,id);
 IF public.p6one_billing_document_bl_snapshot(v_tenant,v_draft)#>>'{lines,0,totalCents}' IS DISTINCT FROM '10000'
 THEN RAISE EXCEPTION 'Exact authorised export failed'; END IF;

 IF NOT has_table_privilege('authenticated','public.project_financial_periods','UPDATE')
    OR p6one_billing_drafts.billing_temporary_surface_closed() IS NOT TRUE
 THEN RAISE EXCEPTION 'Protected ordinary table permissions must be retained'; END IF;
 DROP POLICY p6one_demo_recipe_period_update_guard ON public.project_financial_periods;
 BEGIN
  PERFORM public.p6one_billing_document_draft_get(v_tenant,v_draft);
  RAISE EXCEPTION 'Missing restrictive period policy ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 CREATE POLICY p6one_demo_recipe_period_update_guard ON public.project_financial_periods
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id))
  WITH CHECK (p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id));
 GRANT UPDATE(id) ON public.project_financial_periods TO anon;
 BEGIN
  PERFORM public.p6one_billing_document_draft_get(v_tenant,v_draft);
  RAISE EXCEPTION 'Disallowed anonymous write ACL ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 REVOKE UPDATE(id) ON public.project_financial_periods FROM anon;
 GRANT TRUNCATE ON public.project_financial_periods TO authenticated;
 BEGIN
  PERFORM public.p6one_billing_document_draft_get(v_tenant,v_draft);
  RAISE EXCEPTION 'TRUNCATE privilege ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 REVOKE TRUNCATE ON public.project_financial_periods FROM authenticated;
 EXECUTE 'GRANT EXECUTE ON FUNCTION public.p6_finance_period_command(uuid) TO authenticated';
 BEGIN
  PERFORM public.p6one_billing_document_draft_get(v_tenant,v_draft);
  RAISE EXCEPTION 'Reopened period RPC ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'REVOKE EXECUTE ON FUNCTION public.p6_finance_period_command(uuid) FROM authenticated';
 IF has_function_privilege('authenticated','p6one_billing_drafts.save(uuid,uuid,integer,jsonb)','EXECUTE')
    OR has_function_privilege('authenticated','p6one_billing_drafts.get_draft(uuid,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','p6one_billing_drafts.issue_bl(uuid,uuid,integer)','EXECUTE')
    OR has_function_privilege('authenticated','p6one_billing_drafts.read_bl_snapshot(uuid,uuid)','EXECUTE')
    OR has_function_privilege('anon','p6one_billing_drafts.scoped_save(uuid,uuid,integer,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'A legacy or anonymous route survived'; END IF;
 RAISE NOTICE 'PASS ordinary compatibility, scoped save/get, writer deny, existing APPROVE, PDF and period closure';
END
$test$;

UPDATE public.platform_access_grants SET status='revoked'
 WHERE starts_with(justification,'Temporary DEMO Finance recipe ');
UPDATE p6one_demo_finance_recipe.grant_batches SET revoked_at=statement_timestamp();
COMMIT;
\ir finance-billing-temporary-object-scope-rollback.sql
DO $rollback$
BEGIN
 IF (SELECT count(*) FROM p6one_billing_drafts.issued_references)<>1
   OR NOT has_function_privilege('authenticated','p6one_billing_drafts.save(uuid,uuid,integer,jsonb)','EXECUTE')
   OR has_function_privilege('authenticated','p6one_billing_drafts.scoped_save(uuid,uuid,integer,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Rollback did not restore routing or retained documents'; END IF;
 RAISE NOTICE 'PASS rollback preserves issued reference and restores legacy ACL';
END
$rollback$;
