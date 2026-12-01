\set ON_ERROR_STOP on
-- Run only against an empty local PostgreSQL database. The stubs exercise the
-- exact names and requested actions of the DEMO authorization prerequisite.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_finance_period;
CREATE TABLE public.organizations (id uuid PRIMARY KEY);
INSERT INTO public.organizations VALUES ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.actor',true),'')::uuid
$$;
CREATE FUNCTION p6one_session_read.require_active(p_aal2 boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_aal2 AND current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN
   RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
END $$;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_tenant='00000000-0000-0000-0000-000000000001'::uuid AND auth.uid() IS NOT NULL
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='finance'
    AND (p_permission='READ' OR p_permission='WRITE' AND current_setting('fixture.readonly',true) IS DISTINCT FROM 'yes')
$$;
CREATE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_scope='finance.margins'
   AND p_action IN ('view','create','edit') AND current_setting('fixture.scope',true) IS DISTINCT FROM 'denied'
$$;

\ir ../../docs/p6one-v18/candidates/finance-closure-review.sql

BEGIN;
DO $security$
BEGIN
 IF has_table_privilege('authenticated','p6one_finance_closure.revisions','SELECT,INSERT,UPDATE,DELETE')
  OR has_function_privilege('anon','public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE')
  OR has_function_privilege('service_role','public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE') THEN
   RAISE EXCEPTION 'CLOSURE_ACL_TOO_BROAD';
 END IF;
END
$security$;

SET LOCAL ROLE authenticated;
DO $cases$
DECLARE
 tenant uuid := '00000000-0000-0000-0000-000000000001';
 other_tenant uuid := '00000000-0000-0000-0000-000000000002';
 month date := DATE '2026-01-01';
 result jsonb;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'get');
  RAISE EXCEPTION 'AAL1_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.p6one_finance_closure_review(other_tenant,'month',month,'get');
  RAISE EXCEPTION 'OTHER_TENANT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('fixture.scope','denied',true);
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'get');
  RAISE EXCEPTION 'MARGINS_SCOPE_DENIAL_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('fixture.scope','allowed',true);
 result := public.p6one_finance_closure_review(tenant,'month',month,'get');
 IF result <> '{"canWrite":true,"history":[],"review":null}'::jsonb THEN
   RAISE EXCEPTION 'INVALID_EMPTY_REVIEW %',result;
 END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'save',0,'reviewed','self',month,'immediate');
  RAISE EXCEPTION 'REVIEW_SKIPPED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;

 result := public.p6one_finance_closure_review(tenant,'month',month,'save',0,'in_review','self',month,'started');
 IF result->'review' IS DISTINCT FROM '{"revision":1,"status":"in_review","assignment":"self","dueDate":"2026-01-01","memo":"started"}'::jsonb THEN
   RAISE EXCEPTION 'REVIEW_NOT_CREATED %',result;
 END IF;
 result := public.p6one_finance_closure_review(tenant,'month',month,'get');
 IF result#>>'{review,memo}' IS DISTINCT FROM 'started' THEN RAISE EXCEPTION 'REVIEW_NOT_REOPENED'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'save',0,'planned','keep',month,'stale');
  RAISE EXCEPTION 'OPTIMISTIC_LOCK_IGNORED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',true);
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'save',1,'in_review','self',month,'takeover');
  RAISE EXCEPTION 'OTHER_ASSIGNMENT_TAKEN';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 PERFORM set_config('fixture.readonly','yes',true);
 result := public.p6one_finance_closure_review(tenant,'month',month,'get');
 IF (result->>'canWrite')::boolean IS DISTINCT FROM false
   OR result#>>'{review,assignment}' IS DISTINCT FROM 'other' THEN RAISE EXCEPTION 'READ_ONLY_IGNORED'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'save',1,'planned','keep',month,'change');
  RAISE EXCEPTION 'READ_ONLY_WRITE_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('fixture.readonly','no',true);
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM public.p6one_finance_closure_review(tenant,'year',month,'save',0,'planned','keep',NULL,'year review');
 result := public.p6one_finance_closure_review(tenant,'month',month,'save',1,'reviewed','keep',month,'review complete');
 IF (result#>>'{review,revision}')::integer IS DISTINCT FROM 2
   OR jsonb_array_length(result->'history')<>2 THEN RAISE EXCEPTION 'MISSING_HISTORY'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'save',2,'reviewed','keep',month,'silently rewritten');
  RAISE EXCEPTION 'LOCKED_REVIEW_EDIT_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 BEGIN
  PERFORM public.p6one_finance_closure_review(tenant,'month',month,'save',2,'in_review','keep',month,'review complete');
  RAISE EXCEPTION 'MISSING_REOPEN_REASON_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 result := public.p6one_finance_closure_review(tenant,'month',month,'save',2,'in_review','keep',month,'corrected input');
 IF result#>>'{review,memo}' IS DISTINCT FROM 'corrected input'
   OR (result#>>'{review,revision}')::integer IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'REOPEN_NOT_TRACKED'; END IF;
 result := public.p6one_finance_closure_review(tenant,'year',month,'get');
 IF result#>>'{review,memo}' IS DISTINCT FROM 'year review' THEN RAISE EXCEPTION 'ANNUAL_SCOPE_MIXED'; END IF;
 RAISE NOTICE 'PASS closure review AAL2, tenant, scoped roles, read/write, revision conflict, ownership, annual and monthly separation, reopening history';
END
$cases$;
ROLLBACK;

\ir ../../docs/p6one-v18/candidates/finance-closure-review-rollback.sql

DO $rollback$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='p6one_finance_closure.revisions'::regclass)
  OR has_function_privilege('authenticated','public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)','EXECUTE')
  OR has_schema_privilege('authenticated','p6one_finance_closure','USAGE') THEN
  RAISE EXCEPTION 'CLOSURE_ROLLBACK_INCOMPLETE';
 END IF;
 RAISE NOTICE 'PASS closure rollback disables RPC and retains revisions';
END
$rollback$;
