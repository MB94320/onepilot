-- Close response RPCs without losing assessments, revisions, evidence references or audit events.
BEGIN;
SET LOCAL ROLE postgres;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_responses_save(uuid,uuid,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_responses_read(uuid,uuid) FROM authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
