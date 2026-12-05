\set ON_ERROR_STOP on
\ir finance-expense-draft.fixture.sql
\ir finance-expense-draft.sql

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6one_finance_expense_draft(uuid,date,text,uuid,timestamptz,uuid,boolean,jsonb)','EXECUTE')
    OR has_function_privilege('service_role','public.p6one_finance_expense_draft(uuid,date,text,uuid,timestamptz,uuid,boolean,jsonb)','EXECUTE')
    OR has_table_privilege('authenticated','p6one_finance_expense.draft_receipts','SELECT,INSERT,UPDATE,DELETE')
    OR EXISTS (SELECT FROM pg_policy WHERE polrelid IN ('public.hr_employees'::regclass,
      'public.finance_expense_reports'::regclass,'public.finance_expense_items'::regclass)) THEN
  RAISE EXCEPTION 'SCOPE_OR_RLS_BROADENED';
 END IF;
END $$;

BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
 tenant constant uuid := '00000000-0000-0000-0000-000000000001';
 foreign_tenant constant uuid := '00000000-0000-0000-0000-000000000002';
 project constant uuid := '00000000-0000-0000-0000-000000000101';
 foreign_project constant uuid := '00000000-0000-0000-0000-000000000102';
 january constant date := DATE '2026-01-01';
 february constant date := DATE '2026-02-01';
 key constant uuid := '00000000-0000-0000-0000-000000000041';
 own_line constant jsonb := '{"id":"00000000-0000-0000-0000-000000000051","expenseDate":"2026-01-03","nature":"Rail","netCents":1200,"vatCents":240}';
 other_line constant jsonb := '{"id":"00000000-0000-0000-0000-000000000052","expenseDate":"2026-01-04","nature":"Taxi","netCents":2000,"vatCents":400}';
 receipt jsonb;
 state jsonb;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.expense','yes',true);
 PERFORM set_config('fixture.write','yes',true);
 PERFORM set_config('fixture.aal','aal1',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000024',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'get');
  RAISE EXCEPTION 'AAL1_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000025',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'get');
  RAISE EXCEPTION 'EXPIRED_SESSION_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000021',true);
 PERFORM set_config('fixture.expense','no',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'get');
  RAISE EXCEPTION 'PARENT_FINANCE_IMPLIED_EXPENSE_SCOPE';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.expense','yes',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(foreign_tenant,january,'get');
  RAISE EXCEPTION 'OTHER_TENANT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.write','no',true);
 state := public.p6one_finance_expense_draft(tenant,january,'get');
 IF state->>'canWrite' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'READ_ONLY_ADVERTISES_WRITE'; END IF;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,false,jsonb_build_array(own_line));
  RAISE EXCEPTION 'READ_ONLY_WROTE_DRAFT';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.write','yes',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,foreign_project,false,jsonb_build_array(own_line));
  RAISE EXCEPTION 'FOREIGN_PROJECT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,false,
    jsonb_build_array(own_line,other_line||jsonb_build_object('projectId',foreign_project)));
  RAISE EXCEPTION 'FOREIGN_LINE_PROJECT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,false,
    jsonb_build_array(own_line||'{"receipt_status":"verified"}'::jsonb));
  RAISE EXCEPTION 'APPROVAL_FIELD_INJECTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,false,
    jsonb_build_array(own_line||'{"expenseDate":"2026-02-03"}'::jsonb));
  RAISE EXCEPTION 'OUT_OF_MONTH_LINE_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,false,jsonb_build_array(own_line,own_line));
  RAISE EXCEPTION 'DUPLICATE_LINE_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 receipt := public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,true,jsonb_build_array(own_line,other_line));
 IF receipt#>>'{report,employee_id}' IS DISTINCT FROM '00000000-0000-0000-0000-000000000031'
   OR receipt#>>'{report,report_number}' IS DISTINCT FROM 'NDF-2026-001'
   OR receipt#>>'{report,total_amount}' IS DISTINCT FROM '38.40'
   OR receipt#>>'{report,status}' IS DISTINCT FROM 'draft'
   OR receipt->>'auditId' IS NULL OR jsonb_array_length(receipt->'lines')<>2 THEN
  RAISE EXCEPTION 'WRONG_ATOMIC_DRAFT %',receipt;
 END IF;
 IF public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,true,jsonb_build_array(own_line,other_line))<>receipt THEN
  RAISE EXCEPTION 'REPLAY_WRONG_RECEIPT';
 END IF;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',key,NULL,project,true,jsonb_build_array(own_line));
  RAISE EXCEPTION 'REPLAY_PAYLOAD_CHANGED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,february,'save',gen_random_uuid(),NULL,project,false,
    jsonb_build_array(own_line||'{"id":"00000000-0000-0000-0000-000000000053","expenseDate":"2026-02-03","nature":"Fixture exception after header"}'::jsonb));
  RAISE EXCEPTION 'INVALID_SECOND_STATEMENT_COMMITTED';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF (public.p6one_finance_expense_draft(tenant,february,'get'))->>'state' IS DISTINCT FROM 'empty' THEN
  RAISE EXCEPTION 'FAILED_ITEM_LEFT_PARTIAL_HEADER';
 END IF;
 IF EXISTS (SELECT FROM public.hr_employees) OR EXISTS (SELECT FROM public.finance_expense_reports) THEN
  RAISE EXCEPTION 'DIRECT_RLS_READ_OPENED';
 END IF;
END $$;
COMMIT;

BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
 tenant constant uuid := '00000000-0000-0000-0000-000000000001';
 project constant uuid := '00000000-0000-0000-0000-000000000101';
 january constant date := DATE '2026-01-01';
 own_line constant jsonb := '{"id":"00000000-0000-0000-0000-000000000051","expenseDate":"2026-01-03","nature":"Rail","netCents":1250,"vatCents":250}';
 state jsonb;
 receipt jsonb;
 revision timestamptz;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.expense','yes',true);
 PERFORM set_config('fixture.write','yes',true);
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000021',true);
 state:=public.p6one_finance_expense_draft(tenant,january,'get');
 revision:=(state#>>'{report,updated_at}')::timestamptz;
 IF state#>>'{report,report_number}' IS DISTINCT FROM 'NDF-2026-001' OR state->>'auditId' IS NULL THEN
  RAISE EXCEPTION 'F5_DID_NOT_READ_OWN_DRAFT';
 END IF;
 receipt:=public.p6one_finance_expense_draft(tenant,january,'save',gen_random_uuid(),revision,project,false,jsonb_build_array(own_line));
 IF receipt#>>'{report,total_amount}' IS DISTINCT FROM '15.00' OR jsonb_array_length(receipt->'lines')<>1
   OR (receipt#>>'{report,updated_at}')::timestamptz<=revision THEN
  RAISE EXCEPTION 'WRONG_UPDATED_DRAFT %',receipt;
 END IF;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',gen_random_uuid(),revision,project,false,jsonb_build_array(own_line));
  RAISE EXCEPTION 'CONCURRENT_STALE_REVISION_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 state:=public.p6one_finance_expense_draft(tenant,january,'get');
 IF state->>'auditId' IS DISTINCT FROM receipt->>'auditId' OR state#>>'{lines,0,id}' IS DISTINCT FROM own_line->>'id' THEN
  RAISE EXCEPTION 'F5_READBACK_WRONG_REVISION';
 END IF;
 PERFORM set_config('fixture.project','denied',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'get');
  RAISE EXCEPTION 'REVOKED_PROJECT_STILL_READABLE';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.project','allowed',true);
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000022',true);
 IF (public.p6one_finance_expense_draft(tenant,january,'get'))->>'state' IS DISTINCT FROM 'empty' THEN
  RAISE EXCEPTION 'PEER_DRAFT_READABLE';
 END IF;
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'save',gen_random_uuid(),NULL,project,false,jsonb_build_array(own_line));
  RAISE EXCEPTION 'PEER_LINE_TRANSFERRED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000013',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000023',true);
 PERFORM set_config('fixture.founder','yes',true);
 BEGIN
  PERFORM public.p6one_finance_expense_draft(tenant,january,'get');
  RAISE EXCEPTION 'FOUNDER_BYPASSED_SELF_IDENTITY';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
COMMIT;

-- The second writer has already observed revision two in REPEATABLE READ.
-- The primary writer commits revision three before it attempts the write.
CREATE EXTENSION dblink;
CREATE FUNCTION public.fixture_try_expense_concurrency() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
 v_tenant constant uuid := '00000000-0000-0000-0000-000000000001';
 v_project constant uuid := '00000000-0000-0000-0000-000000000101';
 v_month constant date := DATE '2026-01-01';
 v_input constant jsonb := '[{"id":"00000000-0000-0000-0000-000000000051","expenseDate":"2026-01-03","nature":"Rail","netCents":3000,"vatCents":0}]';
 v_revision timestamptz;
BEGIN
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.expense','yes',true);
 PERFORM set_config('fixture.write','yes',true);
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','00000000-0000-0000-0000-000000000021',true);
 v_revision:=(public.p6one_finance_expense_draft(v_tenant,v_month,'get')#>>'{report,updated_at}')::timestamptz;
 PERFORM public.p6one_finance_expense_draft(v_tenant,v_month,'save',gen_random_uuid(),v_revision,v_project,false,v_input);
 RETURN 'overwritten';
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END $$;
SELECT dblink_connect('expense_writer','dbname='||current_database());
SELECT dblink_exec('expense_writer','BEGIN ISOLATION LEVEL REPEATABLE READ');
SELECT dblink_exec('expense_writer','SET LOCAL ROLE authenticated');
SELECT * FROM dblink('expense_writer','SELECT count(*) FROM public.finance_expense_reports') AS peer(row_count bigint);

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true),
  set_config('fixture.expense','yes',true),set_config('fixture.write','yes',true),
  set_config('fixture.aal','aal2',true),set_config('fixture.session','00000000-0000-0000-0000-000000000021',true);
DO $$
DECLARE
 v_tenant constant uuid := '00000000-0000-0000-0000-000000000001';
 v_project constant uuid := '00000000-0000-0000-0000-000000000101';
 v_month constant date := DATE '2026-01-01';
 v_input constant jsonb := '[{"id":"00000000-0000-0000-0000-000000000051","expenseDate":"2026-01-03","nature":"Rail","netCents":1300,"vatCents":260}]';
 v_revision timestamptz;
BEGIN
 v_revision:=(public.p6one_finance_expense_draft(v_tenant,v_month,'get')#>>'{report,updated_at}')::timestamptz;
 PERFORM public.p6one_finance_expense_draft(v_tenant,v_month,'save',gen_random_uuid(),v_revision,v_project,false,v_input);
END $$;
COMMIT;

DO $$
DECLARE v_status text;
BEGIN
 SELECT status INTO v_status FROM dblink('expense_writer','SELECT public.fixture_try_expense_concurrency()') AS peer(status text);
 IF v_status IS DISTINCT FROM '40001' THEN RAISE EXCEPTION 'CONCURRENT_EXPENSE_WRITER_BYPASSED_REVISION %',v_status; END IF;
 IF (SELECT total_amount FROM public.finance_expense_reports) IS DISTINCT FROM 15.60::numeric THEN
  RAISE EXCEPTION 'CONCURRENT_EXPENSE_DRAFT_OVERWRITTEN';
 END IF;
END $$;
SELECT dblink_exec('expense_writer','ROLLBACK');
SELECT dblink_disconnect('expense_writer');
\ir finance-expense-draft-rollback.sql
DO $$
BEGIN
 IF has_function_privilege('authenticated','public.p6one_finance_expense_draft(uuid,date,text,uuid,timestamptz,uuid,boolean,jsonb)','EXECUTE')
   OR (SELECT count(*) FROM public.finance_expense_reports)<>1
   OR (SELECT count(*) FROM public.finance_expense_items WHERE archived_at IS NULL)<>1
   OR (SELECT count(*) FROM public.finance_expense_items WHERE archived_at IS NOT NULL)<>1
   OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.expense.draft.save')<>3
   OR (SELECT count(*) FROM p6one_finance_expense.draft_receipts)<>3
   OR (SELECT last_value FROM public.project_number_sequences WHERE sequence_kind='ndf')<>1 THEN
  RAISE EXCEPTION 'ROLLBACK_LOSS_OR_OPEN_SCOPE';
 END IF;
END $$;
SELECT 'FINANCE_EXPENSE_DRAFT_ATOMIC_SELF_F5_CONCURRENT_REVISION_ROLLBACK_OK';