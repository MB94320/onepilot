BEGIN;
SET LOCAL lock_timeout='5s';

DO $guard$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_audit_logs'::regclass
    AND c.conname='hr_audit_logs_entity_type_check' AND c.contype='c' AND c.convalidated
    AND NOT c.connoinherit AND md5(pg_get_expr(c.conbin,c.conrelid))='c4e1f2db5211cb977a71a57ee71c1b72'
 )
 THEN RAISE EXCEPTION 'RH_REVIEW_AUDIT_TYPE_CONSTRAINT_DRIFT'; END IF;
END
$guard$;

-- The canonical audit emitters already use these two entity types.
ALTER TABLE public.hr_audit_logs
 DROP CONSTRAINT hr_audit_logs_entity_type_check,
 ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK (entity_type = ANY (ARRAY['employee'::text, 'contract'::text, 'time_activity'::text, 'skill_assessment'::text, 'hr_reference'::text, 'recruitment'::text, 'onboarding'::text, 'review'::text, 'review_cycle'::text]));

COMMIT;
