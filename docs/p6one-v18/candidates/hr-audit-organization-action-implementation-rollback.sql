-- Disable the implementation command, retaining ACT results and their audit.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';
DROP FUNCTION public.p6one_hr_audit_action_record_implementation(uuid,uuid,uuid,timestamptz,date,text,text);
DROP FUNCTION p6one_hr_audit_action_owner_private.record_implementation(uuid,uuid,uuid,timestamptz,date,text,text);
NOTIFY pgrst,'reload schema';
COMMIT;
