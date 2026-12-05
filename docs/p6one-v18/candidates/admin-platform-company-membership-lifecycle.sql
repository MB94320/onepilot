-- Canonical lifecycle for normal company memberships. Hosted DEMO preconditions are exact.
BEGIN;
DO $company_membership_lifecycle$
DECLARE
 v_definition text;
 v_before text;
 v_after text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)') AND md5(prosrc)='15626ff5d9a91a7a11a3ec59f411768c';
 IF v_definition IS NULL THEN RAISE EXCEPTION 'Unexpected definition for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'; END IF;
 v_before:=$anchor_0_0$IF p_scope='platform' AND p_action IS DISTINCT FROM 'set_membership_role'$anchor_0_0$;
 v_after:=$replacement_0_0$IF p_scope='platform' AND p_action NOT IN ('set_membership_role','suspend_membership','reactivate_membership','revoke_membership')$replacement_0_0$;
 IF strpos(v_definition,v_before)=0 OR strpos(substring(v_definition FROM strpos(v_definition,v_before)+length(v_before)),v_before)>0 THEN
  RAISE EXCEPTION 'Unexpected source anchor for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)';
 END IF;
 v_definition:=replace(v_definition,v_before,v_after);
 v_before:=$anchor_0_1$    OR (p_action NOT IN ('set_membership_role','set_membership_expiry') AND p_payload IS DISTINCT FROM '{}'::jsonb)$anchor_0_1$;
 v_after:=$replacement_0_1$    OR (p_scope='tenant' AND p_action NOT IN ('set_membership_role','set_membership_expiry') AND p_payload IS DISTINCT FROM '{}'::jsonb)
    OR (p_scope='platform' AND p_action IN ('suspend_membership','reactivate_membership','revoke_membership') AND (
      length(btrim(p_reason)) NOT BETWEEN 12 AND 500
      OR p_payload IS DISTINCT FROM jsonb_build_object('expected_role',p_payload->'expected_role','expected_revision',p_payload->'expected_revision')
      OR jsonb_typeof(p_payload->'expected_role') IS DISTINCT FROM 'string'
      OR p_payload->>'expected_role' NOT IN ('manager','member','user')
      OR jsonb_typeof(p_payload->'expected_revision') IS DISTINCT FROM 'string'
      OR p_payload->>'expected_revision' !~ '^[0-9a-f]{32}$'))$replacement_0_1$;
 IF strpos(v_definition,v_before)=0 OR strpos(substring(v_definition FROM strpos(v_definition,v_before)+length(v_before)),v_before)>0 THEN
  RAISE EXCEPTION 'Unexpected source anchor for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)';
 END IF;
 v_definition:=replace(v_definition,v_before,v_after);
 v_before:=$anchor_0_2$    OR (v_member.role IN ('executive_director','finance_director')$anchor_0_2$;
 v_after:=$replacement_0_2$    OR (p_scope='platform' AND p_action<>'set_membership_role' AND v_member.role NOT IN ('manager','member','user'))
    OR (v_member.role IN ('executive_director','finance_director')$replacement_0_2$;
 IF strpos(v_definition,v_before)=0 OR strpos(substring(v_definition FROM strpos(v_definition,v_before)+length(v_before)),v_before)>0 THEN
  RAISE EXCEPTION 'Unexpected source anchor for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)';
 END IF;
 v_definition:=replace(v_definition,v_before,v_after);
 v_before:=$anchor_0_3$ IF p_action='archive_membership' THEN$anchor_0_3$;
 v_after:=$replacement_0_3$ IF p_scope='platform' AND p_action<>'set_membership_role' AND (
    p_payload->>'expected_role' IS DISTINCT FROM v_member.role
    OR p_payload->>'expected_revision' IS DISTINCT FROM
      (SELECT md5(m.xmin::text||':'||m.organization_id::text||':'||m.user_id::text||':'||m.status) FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=p_target))
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 IF p_action='archive_membership' THEN$replacement_0_3$;
 IF strpos(v_definition,v_before)=0 OR strpos(substring(v_definition FROM strpos(v_definition,v_before)+length(v_before)),v_before)>0 THEN
  RAISE EXCEPTION 'Unexpected source anchor for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)';
 END IF;
 v_definition:=replace(v_definition,v_before,v_after);
 EXECUTE v_definition;
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)') AND md5(prosrc)='f3022b6b2ed926f2fee91a37c7dfe446') THEN
  RAISE EXCEPTION 'Unexpected resulting definition for p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)';
 END IF;
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)') AND md5(prosrc)='f8583c9649899f2294efcfb2d9684e9d';
 IF v_definition IS NULL THEN RAISE EXCEPTION 'Unexpected definition for p6one_admin_organization_members.read_page(uuid,uuid)'; END IF;
 v_before:=$anchor_1_0$    AND p6one_admin_company_administrator.eligible_account(m.user_id,v_now),false) AS can_manage_administrator,
   CASE$anchor_1_0$;
 v_after:=$replacement_1_0$    AND p6one_admin_company_administrator.eligible_account(m.user_id,v_now),false) AS can_manage_administrator,
   CASE WHEN m.role IN ('manager','member','user') AND m.starts_at<=v_now
    AND ((m.status='active' AND m.suspended_at IS NULL) OR (m.status='suspended' AND m.suspended_at IS NOT NULL))
    AND (m.ends_at IS NULL OR m.ends_at>v_now) AND m.revoked_at IS NULL
    AND EXISTS(SELECT FROM public.organizations o WHERE o.id=m.organization_id AND o.owner_user_id IS DISTINCT FROM m.user_id)
    AND p6one_admin_company_administrator.eligible_account(m.user_id,v_now)
   THEN md5(m.xmin::text||':'||m.organization_id::text||':'||m.user_id::text||':'||m.status) END AS lifecycle_revision,
   CASE$replacement_1_0$;
 IF strpos(v_definition,v_before)=0 OR strpos(substring(v_definition FROM strpos(v_definition,v_before)+length(v_before)),v_before)>0 THEN
  RAISE EXCEPTION 'Unexpected source anchor for p6one_admin_organization_members.read_page(uuid,uuid)';
 END IF;
 v_definition:=replace(v_definition,v_before,v_after);
 EXECUTE v_definition;
 IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_organization_members.read_page(uuid,uuid)') AND md5(prosrc)='fbf766a8bd190867e5b8f94578f9bc37') THEN
  RAISE EXCEPTION 'Unexpected resulting definition for p6one_admin_organization_members.read_page(uuid,uuid)';
 END IF;
END
$company_membership_lifecycle$;
COMMIT;
