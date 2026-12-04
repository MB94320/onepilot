-- Disable the workflow while preserving the locked canonical inventory and audit.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_retention_drafts(text);
DROP FUNCTION public.p6_admin_retention_draft_save(text,text,text,integer,timestamptz,text);
DROP FUNCTION p6one_admin_retention_drafts.read_page(text);
DROP FUNCTION p6one_admin_retention_drafts.save(text,text,text,integer,timestamptz,text);
DROP FUNCTION p6one_admin_retention_drafts.snapshot(public.privacy_retention_policies);
DROP FUNCTION p6one_admin_retention_drafts.require_session();
DROP SCHEMA p6one_admin_retention_drafts;
NOTIFY pgrst,'reload schema';
COMMIT;
