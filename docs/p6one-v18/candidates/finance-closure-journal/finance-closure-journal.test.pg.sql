\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL database.
\ir ../../../../tests/business-completion/finance-closure-workflow.pg.sql

CREATE TABLE public.canonical_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid, organization_id uuid, action_key text, target_type text,
  target_id uuid, result text, metadata jsonb NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- Model the hosted signature without changing the existing review fixture.
DROP FUNCTION p6one_session_read.require_active(boolean);
CREATE TABLE auth.users (id uuid PRIMARY KEY, deleted_at timestamptz, banned_until timestamptz);
CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users, aal text, not_after timestamptz);
CREATE TABLE auth.mfa_factors (user_id uuid REFERENCES auth.users, status text);
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000011');
INSERT INTO auth.sessions VALUES
  ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000011','aal1',NULL),
  ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000011','aal2',NULL),
  ('00000000-0000-0000-0000-000000000023','00000000-0000-0000-0000-000000000011','aal2',TIMESTAMPTZ '1900-01-01');
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true),'session_id',current_setting('fixture.session',true))
$$;
-- Exact live DEMO session guard. The fixture creates only the fields it reads.
CREATE OR REPLACE FUNCTION p6one_session_read.require_active(p_self boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  actor uuid := auth.uid();
  raw_session text := auth.jwt()->>'session_id';
  session_aal text;
BEGIN
  IF actor IS NULL OR auth.role() IS DISTINCT FROM 'authenticated'
     OR NOT EXISTS (SELECT FROM auth.users u WHERE u.id=actor AND u.deleted_at IS NULL
       AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF raw_session IS NULL OR NOT pg_input_is_valid(raw_session,'uuid') THEN
    RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501';
  END IF;
  SELECT s.aal::text INTO session_aal FROM auth.sessions s
    WHERE s.id=raw_session::uuid AND s.user_id=actor
      AND (s.not_after IS NULL OR s.not_after>statement_timestamp());
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE=CASE WHEN p_self THEN 'SESSION_REQUIRED' ELSE 'SESSION_REVOKED' END;
  END IF;
  IF (auth.jwt()->>'aal' = 'aal2' OR EXISTS (
        SELECT FROM auth.mfa_factors f WHERE f.user_id=actor AND f.status='verified'
     )) AND (auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR session_aal IS DISTINCT FROM 'aal2') THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501';
  END IF;
  RETURN raw_session::uuid;
END $function$;
DROP FUNCTION public.p6one_authorize(uuid,text,text);
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,
  p_scope text DEFAULT 'tenant', p_object uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant)
   AND p_module IN ('finance','projects','commerce','documents')
   AND (p_scope<>'project' OR current_setting('fixture.project',true) IS DISTINCT FROM 'denied')
   AND (p_module<>'documents' OR current_setting('fixture.documents',true) IS DISTINCT FROM 'denied')
   AND (p_permission='READ' OR p_permission=current_setting('fixture.action',true)
    OR current_setting('fixture.action',true)='all')
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;

\ir finance-closure-demo-dependencies.fixture.sql

\ir finance-closure-journal.sql
INSERT INTO p6one_finance_closure.journal_periods (organization_id,month,locked,revision)
 VALUES ('00000000-0000-0000-0000-000000000002',DATE '2026-12-01',true,1);
BEGIN;
UPDATE storage.objects SET version='replaced' WHERE id='00000000-0000-0000-0000-000000000801';
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000022',true);
 PERFORM set_config('fixture.action','VALIDATE',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(
    '00000000-0000-0000-0000-000000000001',DATE '2026-12-01','post',gen_random_uuid(),0,'FAE','EUR',100,'BL-2026-001',
    p_evidence_version_id=>'00000000-0000-0000-0000-000000000701',p_source_line_number=>1,p_justification=>'Recette du justificatif modifié');
  RAISE EXCEPTION 'REPLACED_FILE_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'FINANCE_CLOSURE_BL_EVIDENCE_CHANGED' THEN RAISE; END IF;
 END;
END $$;
ROLLBACK;


BEGIN;
DO $$
BEGIN
 IF NOT (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN (
   'p6one_finance_closure.journal_periods'::regclass,'p6one_finance_closure.journal_entries'::regclass,
   'p6one_finance_closure.journal_commands'::regclass,'p6one_finance_closure.journal_tenant_fences'::regclass
 )) OR has_table_privilege('authenticated','p6one_finance_closure.journal_entries','SELECT,INSERT,UPDATE,DELETE')
 OR has_function_privilege('anon','public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)','EXECUTE') THEN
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
 project constant uuid := '00000000-0000-0000-0000-000000000101';
 evidence constant uuid := '00000000-0000-0000-0000-000000000701';
 evidence_note constant text := 'Attestation du montant non facturé au cut-off';
 period_receipt jsonb;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000021',true);
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'get');
  RAISE EXCEPTION 'AAL1_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'get');
  RAISE EXCEPTION 'AAL2_JWT_WITH_AAL1_SESSION_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000023',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'get');
  RAISE EXCEPTION 'EXPIRED_SESSION_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000022',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(foreign_tenant,month,'get');
  RAISE EXCEPTION 'OTHER_TENANT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  INSERT INTO public.project_financial_periods(organization_id,project_id,period_start,period_end)
   VALUES(foreign_tenant,'00000000-0000-0000-0000-000000000102',month,DATE '2026-12-31');
  RAISE EXCEPTION 'INTERTENANT_PERIOD_INSERT_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','denied',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'get');
  RAISE EXCEPTION 'SCOPE_DENIAL_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','allowed',true);
 PERFORM set_config('fixture.action','all',true);
 period_receipt := public.p6_finance_period_command(tenant,project,'create',month,
  '{"forecast_to_complete":0,"payment_terms_days":30,"production_amount":150}');
 PERFORM set_config('fixture.action','READ',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'source',p_source_key=>'BL-2026-001',p_source_line_number=>1);
  RAISE EXCEPTION 'READ_EXPOSED_FAE_SOURCE';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'BL-2026-001',p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'READ_CAN_POST';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('fixture.action','VALIDATE',true);
 result := public.p6one_finance_closure_journal(tenant,month,'source',p_source_key=>'BL-2026-001',p_source_line_number=>1);
 IF result->>'evidenceVersionId' IS DISTINCT FROM evidence::text OR result->>'maximumMinorUnits' IS DISTINCT FROM '15000'
   OR result->>'ref' IS NOT NULL OR result ? 'binding' OR result ? 'sourceEvidence'
   OR result->>'lineNumber' IS DISTINCT FROM '1' THEN
  RAISE EXCEPTION 'UNVERIFIED_OR_EXCESSIVE_FAE_PREVIEW %',result;
 END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',0,'BL-2026-001',p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'ZERO_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FNP','EUR',12345,'BL-2026-001',
   p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'UNSUPPORTED_PROCUREMENT_SOURCE_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',15001,'BL-2026-001',
   p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'AMOUNT_EXCEEDS_BL_LINE';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'BL-2026-001',
   p_evidence_version_id=>gen_random_uuid(),p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'WRONG_EVIDENCE_VERSION_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('fixture.documents','denied',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'BL-2026-001',
   p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'GED_RESTRICTION_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.documents','allowed',true);
 receipt := public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'BL-2026-001',p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
 original := (receipt->>'entryId')::uuid;
 IF original IS NULL OR receipt->>'revision' <> '1' OR receipt->>'auditId' IS NULL THEN RAISE EXCEPTION 'POST_FAILED'; END IF;
 IF public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'BL-2026-001',p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note) <> receipt THEN
  RAISE EXCEPTION 'REPLAY_WRONG_RECEIPT';
 END IF;
 PERFORM set_config('fixture.documents','denied',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12345,'BL-2026-001',
   p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'REPLAY_IGNORED_REVOKED_EVIDENCE_ACCESS';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.documents','allowed',true);
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',post_key,0,'FAE','EUR',12346,'BL-2026-001',p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
  RAISE EXCEPTION 'REPLAY_ALTERED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',gen_random_uuid(),1,'FAE','EUR',12345,'BL-2026-001',p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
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
 PERFORM set_config('fixture.project','denied',true);
 result := public.p6one_finance_closure_journal(tenant,month,'get');
 IF jsonb_array_length(result->'entries')<>0 OR jsonb_array_length(result->'history')<>0 THEN
  RAISE EXCEPTION 'JOURNAL_LEAKED_PROJECT';
 END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'lock',lock_key,1);
  RAISE EXCEPTION 'ORGANIZATION_LOCK_IGNORED_PROJECT_AUTHORITY';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.project','allowed',true);
 result := public.p6one_finance_closure_journal(tenant,month,'lock',lock_key,1);
 IF result->>'locked' <> 'true' THEN RAISE EXCEPTION 'LOCK_FAILED'; END IF;
 result := public.p6one_finance_closure_journal(tenant,month,'get');
 IF result#>>'{reversibleEntryIds,0}' IS DISTINCT FROM original::text OR result#>>'{history,0,action}' IS DISTINCT FROM 'lock'
   OR result#>>'{history,1,action}' IS DISTINCT FROM 'post' OR result#>>'{history,1,bySelf}' IS DISTINCT FROM 'true'
   OR result#>>'{history,1,id}' IS DISTINCT FROM receipt->>'auditId' THEN
  RAISE EXCEPTION 'WRONG_CLOSURE_ACTIONS_OR_AUDIT %',result;
 END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'source',p_source_key=>'BL-2026-001',p_source_line_number=>1);
  RAISE EXCEPTION 'LOCKED_MONTH_OFFERS_FAE_PROOF';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6_finance_period_command(tenant,project,'update',month,'{"production_amount":160}',
   (period_receipt->>'id')::uuid,(period_receipt->>'updatedAt')::timestamptz);
  RAISE EXCEPTION 'PERIOD_COMMAND_CHANGED_CLOSED_MONTH';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'FINANCE_PERIOD_CLOSURE_LOCKED' THEN RAISE; END IF;
 END;
 BEGIN
  UPDATE public.project_financial_periods SET archived_at=clock_timestamp() WHERE id=(period_receipt->>'id')::uuid;
  RAISE EXCEPTION 'LEGACY_ARCHIVE_CHANGED_CLOSED_MONTH';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  UPDATE public.project_financial_periods SET period_start=next_month,period_end=DATE '2027-01-31'
  WHERE id=(period_receipt->>'id')::uuid;
  RAISE EXCEPTION 'LEGACY_MOVE_BYPASSED_LOCK';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  INSERT INTO public.project_financial_periods(organization_id,project_id,period_start,period_end)
   VALUES(tenant,project,DATE '2026-11-15',DATE '2026-12-15');
  RAISE EXCEPTION 'LEGACY_CROSS_MONTH_INSERT_BYPASSED_LOCK';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  DELETE FROM public.project_financial_periods WHERE id=(period_receipt->>'id')::uuid;
  RAISE EXCEPTION 'LEGACY_DELETE_BYPASSED_LOCK';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_journal(tenant,month,'post',gen_random_uuid(),2,'FAE','EUR',1000,'BL-2026-001',
   p_evidence_version_id=>evidence,p_source_line_number=>1,p_justification=>evidence_note);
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
 IF jsonb_array_length(result->'reversibleEntryIds')<>0 OR result#>>'{history,0,action}' IS DISTINCT FROM 'reverse'
  OR result#>>'{completeCoverage,through}' IS DISTINCT FROM '2027-01-31'
  OR result#>>'{entries,0,signedMinorUnits}' IS DISTINCT FROM '12345'
  OR result#>>'{entries,1,signedMinorUnits}' IS DISTINCT FROM '-12345'
  OR result#>>'{entries,1,postedOn}' IS DISTINCT FROM '2027-01-01'
  OR result#>>'{entries,1,reversesEntryId}' IS DISTINCT FROM original::text
  OR result#>>'{entries,1,reconciliationKey}' IS DISTINCT FROM 'BL-2026-001#1'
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
 PERFORM public.p6_finance_period_command(tenant,project,'update',month,'{"production_amount":160}',
  (period_receipt->>'id')::uuid,(period_receipt->>'updatedAt')::timestamptz);
 IF (SELECT production_amount FROM public.project_financial_periods WHERE id=(period_receipt->>'id')::uuid)<>160 THEN
  RAISE EXCEPTION 'REOPENED_PERIOD_NOT_WRITABLE';
 END IF;
END $$;
COMMIT;

-- The second connection takes a stale snapshot before closure. It must not
-- bypass the lock simply because it cannot see the newly inserted period state.
CREATE EXTENSION dblink;
CREATE FUNCTION public.fixture_try_stale_period_write() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO public.project_financial_periods(organization_id,project_id,period_start,period_end)
 VALUES('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101',
  DATE '2027-02-10',DATE '2027-02-28');
 RETURN 'inserted';
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END $$;
-- An existing period is writable before close through the historical application command.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true),
  set_config('fixture.aal','aal2',true),
  set_config('fixture.session','00000000-0000-0000-0000-000000000022',true),
  set_config('fixture.action','all',true);
SELECT public.p6_finance_period_command('00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000101','create',DATE '2027-02-01',
  '{"forecast_to_complete":0,"payment_terms_days":30,"production_amount":200}');
COMMIT;

SELECT dblink_connect('period_writer','dbname='||current_database());
SELECT dblink_exec('period_writer','BEGIN ISOLATION LEVEL REPEATABLE READ');
SELECT * FROM dblink('period_writer','SELECT count(*) FROM public.organizations') AS peer(row_count bigint);

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true),
  set_config('fixture.aal','aal2',true),
  set_config('fixture.session','00000000-0000-0000-0000-000000000022',true),
  set_config('fixture.action','APPROVE',true);
SELECT public.p6one_finance_closure_journal('00000000-0000-0000-0000-000000000001',DATE '2027-02-01',
  'lock',gen_random_uuid(),0);
COMMIT;

DO $$
DECLARE v_status text;
BEGIN
 SELECT status INTO v_status FROM dblink('period_writer','SELECT public.fixture_try_stale_period_write()') AS peer(status text);
 IF v_status IS DISTINCT FROM '40001' THEN RAISE EXCEPTION 'STALE_PERIOD_WRITER_BYPASSED_LOCK %',v_status; END IF;
END $$;
SELECT dblink_exec('period_writer','ROLLBACK');
SELECT dblink_disconnect('period_writer');

\ir finance-closure-journal-rollback.sql
DO $$
BEGIN
 IF has_function_privilege('authenticated','public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)','EXECUTE')
    OR (SELECT count(*) FROM p6one_finance_closure.journal_entries)<>2
    OR (SELECT count(*) FROM p6one_finance_closure.journal_commands)<>5
    OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.project_financial_periods'::regclass
      AND tgname='finance_closure_project_period_lock' AND tgenabled IN ('O','A'))
    OR NOT EXISTS (SELECT FROM p6one_finance_closure.journal_periods
      WHERE organization_id='00000000-0000-0000-0000-000000000001' AND month=DATE '2027-02-01' AND locked)
    OR (SELECT count(*) FROM p6one_finance_closure.journal_entries
      WHERE source_evidence->>'documentVersionId'='00000000-0000-0000-0000-000000000701')<>2
    OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key LIKE 'finance.closure.journal.%')<>5
    OR NOT EXISTS (SELECT FROM public.canonical_audit_events WHERE metadata->>'reopenReason'='Finance review' AND actor_user_id='00000000-0000-0000-0000-000000000011') THEN
  RAISE EXCEPTION 'ROLLBACK_LOSS_OR_OPEN_ACL';
 END IF;
END $$;
BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
 v_tenant constant uuid := '00000000-0000-0000-0000-000000000001';
 v_project constant uuid := '00000000-0000-0000-0000-000000000101';
 v_locked public.project_financial_periods%ROWTYPE;
 v_open public.project_financial_periods%ROWTYPE;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000022',true);
 PERFORM set_config('fixture.action','all',true);
 SELECT * INTO STRICT v_locked FROM public.project_financial_periods
  WHERE organization_id=v_tenant AND project_id=v_project AND period_start=DATE '2027-02-01';
 BEGIN
  PERFORM public.p6_finance_period_command(v_tenant,v_project,'update',v_locked.period_start,'{"production_amount":250}',
    v_locked.id,v_locked.updated_at);
  RAISE EXCEPTION 'APPLICATION_ROLLBACK_SILENTLY_REOPENED_PERIOD';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'FINANCE_PERIOD_CLOSURE_LOCKED' THEN RAISE; END IF;
 END;
 BEGIN
  UPDATE public.project_financial_periods SET archived_at=clock_timestamp() WHERE id=v_locked.id;
  RAISE EXCEPTION 'DATABASE_ROLLBACK_SILENTLY_DISABLED_LEGACY_LOCK';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'FINANCE_PERIOD_CLOSURE_LOCKED' THEN RAISE; END IF;
 END;
 IF (SELECT production_amount FROM public.project_financial_periods WHERE id=v_locked.id) IS DISTINCT FROM 200::numeric
    OR (SELECT archived_at FROM public.project_financial_periods WHERE id=v_locked.id) IS NOT NULL THEN
  RAISE EXCEPTION 'LOCKED_PERIOD_CHANGED_AFTER_ROLLBACK';
 END IF;
 SELECT * INTO STRICT v_open FROM public.project_financial_periods
  WHERE organization_id=v_tenant AND project_id=v_project AND period_start=DATE '2026-12-01';
 PERFORM public.p6_finance_period_command(v_tenant,v_project,'update',v_open.period_start,'{"production_amount":165}',
   v_open.id,v_open.updated_at);
 IF (SELECT production_amount FROM public.project_financial_periods WHERE id=v_open.id) IS DISTINCT FROM 165::numeric THEN
  RAISE EXCEPTION 'ROLLBACK_BLOCKED_OPEN_PERIOD';
 END IF;
END $$;
ROLLBACK;

SELECT 'FINANCE_CLOSURE_JOURNAL_POST_LOCK_REVERSE_REOPEN_ROLLBACK_OK';