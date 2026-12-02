\set ON_ERROR_STOP on
-- Empty disposable PostgreSQL only. Authentication and grant resolvers are fixture contracts.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_finance_period;
CREATE TABLE public.organizations(id uuid PRIMARY KEY);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid,archived_at timestamptz);
CREATE TABLE public.project_financial_periods(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,
 period_start date,period_end date,archived_at timestamptz,UNIQUE(organization_id,project_id,period_start));
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,
 target_type text,target_id uuid,result text,metadata jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
RETURN nullif(current_setting('fixture.uid',true),'')::uuid;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE
RETURN p_tenant='00000000-0000-4000-8000-000000000001'::uuid;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
RETURN coalesce(current_setting('fixture.founder',true),'')='yes';
CREATE FUNCTION p6one_session_read.require_active(p_self boolean) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF current_setting('fixture.aal2',true) IS DISTINCT FROM 'yes' THEN
  RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_action text,
  p_scope text DEFAULT 'tenant',p_id uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE
RETURN public.is_organization_member(p_tenant) AND p_module IN ('projects','finance')
 AND (p_scope='tenant' OR (p_scope='project' AND p_id=ANY(ARRAY[
   '00000000-0000-4000-8000-000000000004'::uuid,'00000000-0000-4000-8000-000000000006'::uuid])))
 AND (p_action='READ' OR (p_action='WRITE' AND current_setting('fixture.mode',true)='write'));
CREATE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
 RETURNS boolean LANGUAGE sql STABLE
RETURN p_scope='finance.margins' AND public.is_organization_member(p_tenant) AND
  current_setting('fixture.scope',true)='margins' AND p_action IN ('view','create','edit');
CREATE FUNCTION p6one_finance_period.demo_recipe_grant_state(p_tenant uuid) RETURNS text LANGUAGE sql STABLE
RETURN coalesce(nullif(current_setting('fixture.recipe',true),''),'none');

INSERT INTO public.organizations VALUES('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');
INSERT INTO public.project_projects VALUES
 ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001',NULL),
 ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000001',NULL),
 ('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000002',NULL);
INSERT INTO public.project_financial_periods VALUES
 ('00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','2026-02-01','2026-02-28',NULL);

\ir ../../../supabase/migrations/20261201222343_p6one_finance_management_closure_review.sql
\ir finance-project-review.sql

DO $proof$
BEGIN
 IF has_table_privilege('authenticated','p6one_finance_closure.project_revisions','SELECT')
   OR has_function_privilege('authenticated','p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE')
   OR has_function_privilege('anon','public.p6one_finance_project_review(uuid,uuid,date,text,integer,text,text,date,text)','EXECUTE') THEN
   RAISE EXCEPTION 'Unintended ACL';
 END IF;
END
$proof$;

SET ROLE authenticated;
SELECT set_config('fixture.uid','00000000-0000-4000-8000-000000000003',false),
 set_config('fixture.aal2','yes',false),set_config('fixture.scope','margins',false),
 set_config('fixture.mode','write',false);
DO $proof$
DECLARE
 tenant uuid:='00000000-0000-4000-8000-000000000001';
 foreign_tenant uuid:='00000000-0000-4000-8000-000000000002';
 project uuid:='00000000-0000-4000-8000-000000000004';
 neighbor uuid:='00000000-0000-4000-8000-000000000005';
 foreign_project uuid:='00000000-0000-4000-8000-000000000006';
 response jsonb;
BEGIN
 SELECT public.p6one_finance_project_review(tenant,project,'2026-03-01','get') INTO response;
 IF response->>'sourceReady'<>'false' OR response->>'canWrite'<>'false' THEN
   RAISE EXCEPTION 'Missing source advertised as writeable';
 END IF;
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-03-01','save',0,'planned','keep',NULL,'No source');
  RAISE EXCEPTION 'Unsubstantiated month accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,neighbor,'2026-02-01','get');
  RAISE EXCEPTION 'Neighbor project accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,foreign_project,'2026-02-01','get');
  RAISE EXCEPTION 'Foreign scope accepted via claimed same tenant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_project_review(foreign_tenant,foreign_project,'2026-02-01','get');
  RAISE EXCEPTION 'Foreign tenant accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','billing',true);
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','get');
  RAISE EXCEPTION 'Billing scope accepted as Margins';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','margins',true);
 PERFORM set_config('fixture.aal2','no',true);
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','get');
  RAISE EXCEPTION 'Insufficient authentication accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal2','yes',true);
 PERFORM set_config('fixture.founder','yes',true);
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','get');
  RAISE EXCEPTION 'Platform-role shortcut accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.founder','no',true);

 PERFORM set_config('fixture.mode','read',true);
 SELECT public.p6one_finance_project_review(tenant,project,'2026-02-01','get') INTO response;
 IF response->>'canWrite'<>'false' OR response->>'sourceReady'<>'true' THEN RAISE EXCEPTION 'Read/write isolation failed'; END IF;
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','save',0,'planned','keep',NULL,'Read only');
  RAISE EXCEPTION 'Read-only actor changed project review';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.mode','write',true);

 PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','save',0,'in_review','self','2026-03-03','Review');
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','save',0,'in_review','self','2026-03-03','Stale');
  RAISE EXCEPTION 'Stale write accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','save',1,'reviewed','keep','2026-03-03','Checks complete');
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','save',2,'in_review','keep','2026-03-03','Checks complete');
  RAISE EXCEPTION 'Reopen without reason accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 SELECT public.p6one_finance_project_review(tenant,project,'2026-02-01','save',2,'in_review','keep','2026-03-03','Reconciling correction') INTO response;
 IF (response->'review'->>'revision')::int<>3 OR jsonb_array_length(response->'history')<>3 THEN
   RAISE EXCEPTION 'Project write or history failed';
 END IF;

 PERFORM public.p6one_finance_closure_review(tenant,'year','2026-01-01','save',0,'planned','keep',NULL,'Annual management review');
 PERFORM set_config('fixture.recipe','active',true);
 PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','get');
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'year','2026-01-01','get');
  RAISE EXCEPTION 'Temporary actor read annual organisation review';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month','2026-02-01','save',0,'planned','keep',NULL,'Organisation');
  RAISE EXCEPTION 'Temporary actor wrote an organisation review';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.recipe','inconsistent',true);
 BEGIN
  PERFORM public.p6one_finance_project_review(tenant,project,'2026-02-01','get');
  RAISE EXCEPTION 'Inconsistent actor read a project review';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$proof$;
RESET ROLE;

DO $proof$
BEGIN
 IF (SELECT count(*) FROM p6one_finance_closure.project_revisions)<>3
 OR (SELECT count(*) FROM p6one_finance_closure.revisions)<>1
 OR (SELECT count(*) FROM public.canonical_audit_events)<>3
 OR EXISTS(SELECT FROM public.canonical_audit_events WHERE metadata?'memo' OR metadata->>'sourcePeriodId' IS NULL) THEN
   RAISE EXCEPTION 'Audit or scoped persistence failed';
 END IF;
END
$proof$;

\ir finance-project-review-disable.sql
DO $proof$
BEGIN
 IF (SELECT count(*) FROM p6one_finance_closure.project_revisions)<>3
 OR (SELECT count(*) FROM p6one_finance_closure.revisions)<>1
 OR NOT has_function_privilege('authenticated','p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.p6one_finance_project_review(uuid,uuid,date,text,integer,text,text,date,text)','EXECUTE') THEN
   RAISE EXCEPTION 'Rollback did not restore old contract and preserve history';
 END IF;
 RAISE NOTICE 'PASS project month scope, source, role, AAL2, versioning, audit, organisation protection and rollback';
END
$proof$;
