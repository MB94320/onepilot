-- Roll back before closing the draft commands. Preserve all QMS objects and audit data.
BEGIN;
SET LOCAL ROLE postgres;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_list(uuid,text,integer) FROM authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
