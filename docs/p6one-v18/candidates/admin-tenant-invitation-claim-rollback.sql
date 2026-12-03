-- Deactivate the command family. Preserve invitations, memberships, hashes and audit history.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_invitation_claim_status(uuid,uuid);
DROP FUNCTION p6one_admin_invite_claim.read_status(uuid,uuid);
DROP FUNCTION public.p6_admin_invitation_claim_activate(uuid,uuid,text);
DROP FUNCTION public.p6_admin_invitation_claim_verify(uuid,uuid,text);
DROP FUNCTION public.p6_admin_invitation_claim_prepare(uuid,uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.activate(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.verify(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.check_issuer(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean);
DROP FUNCTION p6one_admin_invite_claim.lock_recipient(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.lock_invitation(uuid,uuid);
REVOKE ALL ON SCHEMA p6one_admin_invite_claim FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
