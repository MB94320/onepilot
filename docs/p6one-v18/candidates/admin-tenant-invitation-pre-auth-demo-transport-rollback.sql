-- Close admission and preserve the selected invitation, any reservation and all audit.
BEGIN;
SET LOCAL search_path=pg_catalog;
UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=false WHERE singleton;
DROP FUNCTION public.p6_admin_invitation_pre_auth_demo_reconcile(uuid,uuid,uuid,uuid);
DROP FUNCTION public.p6_admin_invitation_pre_auth_demo_reserve(uuid,uuid,text,text,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
