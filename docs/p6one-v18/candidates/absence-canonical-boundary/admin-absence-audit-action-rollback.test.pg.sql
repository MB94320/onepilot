\set ON_ERROR_STOP on
CREATE TABLE public.hr_absence_approvals(action text NOT NULL);
ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
 CHECK(action IN ('created','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND (c.convalidated OR EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated'))
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','updated','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));
 
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;

INSERT INTO public.hr_absence_approvals VALUES ('submitted');

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c' AND c.convalidated
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored')) NOT VALID;
 IF NOT EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated')
 THEN ALTER TABLE public.hr_absence_approvals VALIDATE CONSTRAINT hr_absence_approvals_action_valid; END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;

DO $$BEGIN
 IF NOT (SELECT convalidated FROM pg_constraint WHERE conname='hr_absence_approvals_action_valid')
 THEN RAISE EXCEPTION 'rollback should preserve validation with no updated rows'; END IF;
END $$;

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND (c.convalidated OR EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated'))
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','updated','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));
 
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;

INSERT INTO public.hr_absence_approvals VALUES ('updated');

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c' AND c.convalidated
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored')) NOT VALID;
 IF NOT EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated')
 THEN ALTER TABLE public.hr_absence_approvals VALIDATE CONSTRAINT hr_absence_approvals_action_valid; END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;

DO $$BEGIN
 IF (SELECT convalidated FROM pg_constraint WHERE conname='hr_absence_approvals_action_valid')
  OR (SELECT count(*) FROM public.hr_absence_approvals WHERE action='updated')<>1
 THEN RAISE EXCEPTION 'rollback did not retain the exact historical updated row'; END IF;
 BEGIN
  INSERT INTO public.hr_absence_approvals VALUES ('updated');
  RAISE EXCEPTION 'constraint should reject a new updated row after rollback';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $$;

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND (c.convalidated OR EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated'))
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','updated','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));
 
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;

DO $$BEGIN
 IF NOT (SELECT convalidated FROM pg_constraint WHERE conname='hr_absence_approvals_action_valid')
  OR (SELECT count(*) FROM public.hr_absence_approvals WHERE action='updated')<>1
 THEN RAISE EXCEPTION 'reapply failed after history-preserving rollback'; END IF;
END $$;
SELECT 'ABSENCE_AUDIT_CONSTRAINT_ROLLBACK_PASS exact_digest=true validated_if_possible=true historical_update_preserved=true new_out_of_contract_denied=true reapply=true';
