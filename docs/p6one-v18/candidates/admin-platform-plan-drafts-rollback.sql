-- Remove the commands; private drafts and immutable audit events are retained.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_plan_drafts(text);
DROP FUNCTION public.p6_admin_plan_draft_save(text,text,text,text,timestamptz,text);
DROP FUNCTION p6one_admin_plan_drafts.read_page(text);
DROP FUNCTION p6one_admin_plan_drafts.save(text,text,text,text,timestamptz,text);
DROP FUNCTION p6one_admin_plan_drafts.owned_draft(public.platform_plans);
DROP FUNCTION p6one_admin_plan_drafts.snapshot(public.platform_plans);
DROP FUNCTION p6one_admin_plan_drafts.require_session();
DROP SCHEMA p6one_admin_plan_drafts;
NOTIFY pgrst,'reload schema';
COMMIT;
