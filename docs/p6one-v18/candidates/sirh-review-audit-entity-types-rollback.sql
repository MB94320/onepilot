BEGIN;
SET LOCAL lock_timeout='5s';

DO $guard$
BEGIN
 IF NOT EXISTS (
  SELECT FROM pg_constraint c
  WHERE c.conrelid='public.hr_audit_logs'::regclass
   AND c.conname='hr_audit_logs_entity_type_check' AND c.contype='c' AND c.convalidated
   AND NOT c.connoinherit AND pg_get_expr(c.conbin,c.conrelid)='(entity_type = ANY (ARRAY[''employee''::text, ''contract''::text, ''time_activity''::text, ''skill_assessment''::text, ''hr_reference''::text, ''recruitment''::text, ''onboarding''::text, ''review''::text, ''review_cycle''::text]))'
 )
 THEN RAISE EXCEPTION 'RH_REVIEW_AUDIT_TYPE_ROLLBACK_DRIFT'; END IF;
END
$guard$;

-- Preserve existing review audit rows. Reinstates the prior check for new
-- writes while allowing the append-only historical rows to remain.
ALTER TABLE public.hr_audit_logs
 DROP CONSTRAINT hr_audit_logs_entity_type_check,
 ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK (((entity_type = ANY (ARRAY['employee'::text, 'contract'::text, 'time_activity'::text, 'skill_assessment'::text, 'hr_reference'::text])) OR (entity_type = 'recruitment'::text) OR (entity_type = 'onboarding'::text))) NOT VALID;

DO $validate$
BEGIN
 IF NOT EXISTS(SELECT FROM public.hr_audit_logs WHERE entity_type IN ('review','review_cycle')) THEN
  ALTER TABLE public.hr_audit_logs VALIDATE CONSTRAINT hr_audit_logs_entity_type_check;
 END IF;
END
$validate$;

COMMIT;
