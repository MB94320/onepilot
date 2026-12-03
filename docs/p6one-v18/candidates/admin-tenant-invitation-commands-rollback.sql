-- Withdraw only invitation commands. Preserve prepared/cancelled invitations and audit events.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_invitation_read(uuid,uuid);
DROP FUNCTION public.p6_admin_invitation_capability(uuid);
DROP FUNCTION public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb);
DROP FUNCTION p6one_admin_invitation.read_receipt(uuid,uuid);
DROP FUNCTION p6one_admin_invitation.capability(uuid);
DROP FUNCTION p6one_admin_invitation.operate(uuid,text,uuid,text,jsonb);
DROP FUNCTION p6one_admin_invitation.receipt(public.admin_user_invitations);
DROP SCHEMA p6one_admin_invitation;
NOTIFY pgrst,'reload schema';
COMMIT;
