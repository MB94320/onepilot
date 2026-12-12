-- Retain reviews, source authors, revisions and QMS events. Close the feature entry points.
BEGIN;
SET LOCAL ROLE postgres;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_review_response(uuid,uuid,uuid,integer) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_audit_review_scope(uuid,uuid) FROM authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
