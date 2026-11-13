-- Structural/anonymous SQL checks only. No SET ROLE, simulated claims or JWT.
-- Executed inside a runner transaction; all test inserts are rolled back.
DO $test$
DECLARE
  v_function record;
  v_rows integer;
  v_event uuid := gen_random_uuid();
BEGIN
  SELECT proowner,prosecdef,proconfig INTO v_function FROM pg_proc
    WHERE oid='public.p6one_mfa_recovery_guard()'::regprocedure;
  IF v_function.proowner <> 'postgres'::regrole OR NOT v_function.prosecdef
     OR NOT ('search_path=pg_catalog'=ANY(v_function.proconfig)) THEN
    RAISE EXCEPTION 'FAIL_GUARD_OWNER_OR_SEARCH_PATH';
  END IF;
  IF NOT has_function_privilege('anon','public.p6one_mfa_recovery_guard()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.p6one_mfa_recovery_guard()','EXECUTE') THEN
    RAISE EXCEPTION 'FAIL_GUARD_REQUIRED_EXECUTE';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p,
      LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid='public.p6one_mfa_recovery_guard()'::regprocedure AND a.grantee=0
  ) THEN RAISE EXCEPTION 'FAIL_PUBLIC_EXECUTE'; END IF;
  IF has_table_privilege('anon','p6one_admin.mfa_recovery_quarantines','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('authenticated','p6one_admin.mfa_recovery_quarantines','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('anon','p6one_admin.mfa_recovery_audit_events','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('authenticated','p6one_admin.mfa_recovery_audit_events','SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'FAIL_PRIVATE_LEDGER_PRIVILEGES';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='p6one_admin.mfa_recovery_quarantines'::regclass AND relrowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='p6one_admin.mfa_recovery_audit_events'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'FAIL_NEW_PRIVATE_LEDGER_RLS';
  END IF;

  SELECT count(*) INTO v_rows FROM p6one_admin.mfa_recovery_audit_events;
  PERFORM public.p6one_mfa_recovery_guard(); -- Real unauthenticated DB context.
  IF v_rows <> (SELECT count(*) FROM p6one_admin.mfa_recovery_audit_events) THEN
    RAISE EXCEPTION 'FAIL_GUARD_MUTATED_AUDIT';
  END IF;
  INSERT INTO p6one_admin.mfa_recovery_audit_events(id,request_id,subject_id,event,evidence_reference)
    VALUES(v_event,gen_random_uuid(),gen_random_uuid(),'QUARANTINE_ENFORCED','ROLLBACK-ONLY SQL structural fixture');
  BEGIN
    UPDATE p6one_admin.mfa_recovery_audit_events SET event='RECOVERY_COMPLETED' WHERE id=v_event;
    RAISE EXCEPTION 'FAIL_AUDIT_UPDATE_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM p6one_admin.mfa_recovery_audit_events WHERE id=v_event;
    RAISE EXCEPTION 'FAIL_AUDIT_DELETE_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    TRUNCATE p6one_admin.mfa_recovery_audit_events;
    RAISE EXCEPTION 'FAIL_AUDIT_TRUNCATE_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS structural SQL: owner/path/ACL/private ledger/anonymous no-DML/append-only. No authenticated-session or cross-tenant proof claimed.';
END
$test$;
