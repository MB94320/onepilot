-- Feature rollback: retain organization audits, their frozen catalogue and QMS journal.
BEGIN;
SET LOCAL ROLE postgres;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_create(uuid,uuid,text,date,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_read(uuid,uuid) FROM authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
