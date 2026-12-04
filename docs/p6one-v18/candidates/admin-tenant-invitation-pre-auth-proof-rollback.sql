-- Disable the local foundation without discarding historical reservations or audit.
BEGIN;
UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=false WHERE singleton;
REVOKE EXECUTE ON FUNCTION public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text),p6one_admin_invite_claim.issue_pre_auth(uuid,uuid,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid) FROM supabase_auth_admin;
REVOKE USAGE ON SCHEMA p6one_admin_invite_claim FROM supabase_auth_admin;
DROP FUNCTION public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.issue_pre_auth(uuid,uuid,text);
DROP FUNCTION p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid);
COMMIT;
