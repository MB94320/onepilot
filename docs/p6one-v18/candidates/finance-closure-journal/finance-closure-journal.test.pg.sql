\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL database.
\ir ../../../../tests/business-completion/finance-closure-workflow.pg.sql

CREATE TABLE public.canonical_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid, organization_id uuid, action_key text, target_type text,
  target_id uuid, result text, metadata jsonb NOT NULL
);
-- Model the hosted signature without changing the existing review fixture.
DROP FUNCTION p6one_session_read.require_active(boolean);
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF $1 AND current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN
   RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END $$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='finance' AND (
   p_permission='READ' OR p_permission=current_setting('fixture.action',true)
     OR current_setting('fixture.action',true)='all'
 )
$$;

\ir finance-closure-journal.sql
BEGIN;
DO $$
BEGIN
 IF NOT (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN (
   'p6one_finance_closure.journal_periods'::regclass,'p6one_finance_closure.journal_entries'::regclass,
   'p6one_finance_closure.journal_commands'::regclass
 )) OR has_table_privilege('authenticated','p6one_finance_closure.journal_entries','SELECT,INSERT,UPDATE,DELETE')
 OR has_function_privilege('anon','public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text)','EXECUTE') THEN
   RAISE EXCEPTION 'JOURNAL_ACL_TOO_BROAD';
 END IF;
END $$;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
 tenant constant uuid := '00000000-0000-0000-0000-000000000001';
 foreign_tenant constant uuid := '00000000-0000-0000-0000-000000000002';
 month constant date := DATE '2026-12-01';
 next_month constant date := DATE '2027-01-01';
 post_key constant uuid := '00000000-1111-0000-0000-000000000001';
 lock_key constant uuid := '00000000-1111-0000-0000-000000000002';
 reverse_key constant uuid := '00000000-1111-0000-0000-000000000003';
 result jsonb;
 receipt jsonb;
 original uuid;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'get');
  RAISE EXCEPTION 'AAL1_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(foreign_tenant,month,'get');
  RAISE EXCEPTION 'OTHER_TENANT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','denied',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'get');
  RAISE EXCEPTION 'SCOPE_DENIAL_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','allowed',true);
 PERFORM set_config('fixture.action','READ',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'ORDER-1/LINE-1');
  RAISE EXCEPTION 'READ_CAN_POST';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.action','VALIDATE',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',0,'ORDER-1/LINE-1');
  RAISE EXCEPTION 'ZERO_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 receipt := public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'ORDER-1/LINE-1');
 original := (receipt->>'entryId')::uuid;
 IF original IS NULL OR receipt->>'revision' <> '1' THEN RAISE EXCEPTION 'POST_FAILED'; END IF;
 IF public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'ORDER-1/LINE-1') <> receipt THEN
  RAISE EXCEPTION 'REPLAY_WRONG_RECEIPT';
 END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12346,'ORDER-1/LINE-1');
  RAISE EXCEPTION 'REPLAY_ALTERED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',gen_random_uuid(),1,'FAE','EUR',12345,'ORDER-1/LINE-1');
  RAISE EXCEPTION 'DUPLICATE_SOURCE_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'lock',lock_key,1);
  RAISE EXCEPTION 'VALIDATE_CAN_LOCK';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.action','all',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'lock',lock_key,0);
  RAISE EXCEPTION 'STALE_LOCK_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 result := public.p6one_finance_closure_journal(tenant,month,'lock',lock_key,1);
 IF result->>'locked' <> 'true' THEN RAISE EXCEPTION 'LOCK_FAILED'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',gen_random_uuid(),2,'PCA','EUR',-1000,'ORDER-2/LINE-3');
  RAISE EXCEPTION 'POST_TO_LOCKED_MONTH_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'reverse',reverse_key,2,p_original_entry_id=>gen_random_uuid());
  RAISE EXCEPTION 'MISSING_ORIGINAL_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 receipt := public.p6one_finance_closure_journal(tenant,month,'reverse',reverse_key,2,p_original_entry_id=>original);
 IF public.p6one_finance_closure_journal(tenant,month,'reverse',reverse_key,2,p_original_entry_id=>original) <> receipt THEN
  RAISE EXCEPTION 'REVERSE_RETRY_WRONG_RECEIPT'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'reverse',gen_random_uuid(),3,p_original_entry_id=>original);
  RAISE EXCEPTION 'DOUBLE_REVERSE_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 result := public.p6one_finance_closure_journal(tenant,month,'get');
 IF result#>>'{completeCoverage,through}' IS DISTINCT FROM '2027-01-31'
  OR result#>>'{entries,0,signedMinorUnits}' IS DISTINCT FROM '12345'
  OR result#>>'{entries,1,signedMinorUnits}' IS DISTINCT FROM '-12345'
  OR result#>>'{entries,1,postedOn}' IS DISTINCT FROM '2027-01-01'
  OR result#>>'{entries,1,reversesEntryId}' IS DISTINCT FROM original::text
  OR result#>>'{entries,1,reconciliationKey}' IS DISTINCT FROM 'ORDER-1/LINE-1'
  OR result#>>'{entries,1,kind}' IS DISTINCT FROM 'FAE'
  OR result#>>'{entries,1,currency}' IS DISTINCT FROM 'EUR' THEN
  RAISE EXCEPTION 'WRONG_RECONCILIATION_SNAPSHOT %', result;
 END IF;
 result := public.p6one_finance_closure_journal(tenant,next_month,'get');
 IF result->>'revision' <> '1' THEN RAISE EXCEPTION 'TARGET_REVISION_NOT_ADVANCED'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'reopen',gen_random_uuid(),3,p_reopen_reason=>' ');
  RAISE EXCEPTION 'MOTIVE_NOT_REQUIRED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 result := public.p6one_finance_closure_journal(tenant,month,'reopen',gen_random_uuid(),3,p_reopen_reason=>'Finance review');
 IF result->>'locked' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'REOPEN_FAILED'; END IF;
END $$;
COMMIT;

\ir finance-closure-journal-rollback.sql
DO $$
BEGIN
 IF has_function_privilege('authenticated','public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text)','EXECUTE')
    OR (SELECT count(*) FROM p6one_finance_closure.journal_entries)<>2
    OR (SELECT count(*) FROM p6one_finance_closure.journal_commands)<>4
    OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key LIKE 'finance.closure.journal.%')<>4
    OR NOT EXISTS (SELECT FROM public.canonical_audit_events WHERE metadata->>'reopenReason'='Finance review') THEN
  RAISE EXCEPTION 'ROLLBACK_LOSS_OR_OPEN_ACL';
 END IF;
END $$;
SELECT 'FINANCE_CLOSURE_JOURNAL_POST_LOCK_REVERSE_REOPEN_ROLLBACK_OK';