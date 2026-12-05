-- Recognize the original membership proved by the accepted canonical invitation in the exact tenant.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF to_regprocedure('p6one_admin_company_administrator.eligible_account(uuid,timestamptz)') IS NULL
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('p6one_admin_invite_claim.proofs') AND relrowsecurity AND relforcerowsecurity)
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('public.admin_user_invitations') AND relrowsecurity)
 OR NOT has_table_privilege(current_user,'p6one_admin_invite_claim.proofs','SELECT')
 OR (SELECT count(*) FROM pg_proc WHERE oid IN (
  to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'),
  to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)'))
  AND proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) AND prosecdef)<>2
 THEN RAISE EXCEPTION 'ADM02_COMPANY_MEMBERSHIP_PROVENANCE_BASELINE_DRIFT'; END IF;
END
$precondition$;
CREATE FUNCTION p6one_admin_company_administrator.eligible_membership_target(p_tenant uuid,p_target uuid,p_at timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $provenance$
 SELECT p6one_admin_company_administrator.eligible_account(p_target,p_at)
 OR (
  auth.jwt()->>'iss'='https://rstazhtzkfftspusooqc.supabase.co/auth/v1' AND p_target<>auth.uid()
  AND EXISTS(SELECT FROM auth.users u WHERE u.id=p_target AND u.role='authenticated'
   AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=p_at))
  AND NOT EXISTS(SELECT FROM public.platform_superadmins g WHERE g.user_id=p_target)
  AND EXISTS(
   SELECT FROM public.organization_members m
   JOIN public.admin_user_invitations i ON i.organization_id=m.organization_id AND i.invited_user_id=m.user_id
   JOIN p6one_admin_invite_claim.proofs p ON p.invitation_id=i.id AND p.organization_id=i.organization_id
    AND p.user_id=i.invited_user_id AND p.issuer_id=i.invited_by AND p.activated_at=i.accepted_at
   WHERE m.organization_id=p_tenant AND m.user_id=p_target
    AND i.status='accepted' AND i.intended_role='member' AND i.access_type='subscription'
    AND i.revoked_at IS NULL AND i.sent_at IS NULL
    AND p.verified_at IS NOT NULL AND p.activated_at IS NOT NULL AND p.activated_at<=p_at
    AND m.starts_at BETWEEN p.verified_at AND p.activated_at
  )
 )
$provenance$;
REVOKE ALL ON FUNCTION p6one_admin_company_administrator.eligible_membership_target(uuid,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
DO $company_membership_provenance$
DECLARE
 v_definition text;
 v_old text;
 v_new text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc
 WHERE oid=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)') AND md5(prosrc)='f3022b6b2ed926f2fee91a37c7dfe446';
 IF v_definition IS NULL THEN RAISE EXCEPTION 'Unexpected definition for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
 v_old:=$signature$p6one_admin_company_administrator.eligible_account(p_target,v_now)$signature$;
 v_new:=$signature$p6one_admin_company_administrator.eligible_membership_target(p_tenant,p_target,v_now)$signature$;
 IF (length(v_definition)-length(replace(v_definition,v_old,'')))/length(v_old)<>1
 THEN RAISE EXCEPTION 'Unexpected source anchors for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)') AND md5(prosrc)='39e58eed18b2a4f3fbbf013e74660b64')
 THEN RAISE EXCEPTION 'Unexpected resulting definition for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc
 WHERE oid=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)') AND md5(prosrc)='fbf766a8bd190867e5b8f94578f9bc37';
 IF v_definition IS NULL THEN RAISE EXCEPTION 'Unexpected definition for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
 v_old:=$signature$p6one_admin_company_administrator.eligible_account(m.user_id,v_now)$signature$;
 v_new:=$signature$p6one_admin_company_administrator.eligible_membership_target(m.organization_id,m.user_id,v_now)$signature$;
 IF (length(v_definition)-length(replace(v_definition,v_old,'')))/length(v_old)<>2
 THEN RAISE EXCEPTION 'Unexpected source anchors for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)') AND md5(prosrc)='dd0a829ad2ceb870913e65152251cc0e')
 THEN RAISE EXCEPTION 'Unexpected resulting definition for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
END
$company_membership_provenance$;
COMMIT;
