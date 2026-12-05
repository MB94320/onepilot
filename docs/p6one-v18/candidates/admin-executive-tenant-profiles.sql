-- Tenant executive memberships use the existing authorization and lifecycle.
-- This candidate creates no membership and changes no account or ACL.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('public.current_organization_role(uuid)','ac73f4a84fcfaf67289c1f5a5b6135b7'),
   ('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)','34236b1d0bc9935b3c50554cb57cd1c9'),
   ('public.p6_admin_membership_capabilities(uuid)','017c08765f7cd5cd7f59367366ab744f')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
     OR f.prosecdef IS DISTINCT FROM (expected.signature<>'public.p6_admin_membership_capabilities(uuid)')
 ) THEN RAISE EXCEPTION 'ADM_EXECUTIVE_ROLE_BASELINE_DRIFT'; END IF;
END $verify$;

DO $invariants$
BEGIN
 IF EXISTS (SELECT FROM public.organization_members WHERE role IN ('executive_director','finance_director'))
 OR EXISTS (SELECT FROM public.canonical_role_registry WHERE role_key IN ('executive_director','finance_director'))
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('public.canonical_role_registry'::regclass,
     'public.canonical_role_permissions'::regclass,'public.organization_members'::regclass) AND NOT relrowsecurity)
 OR EXISTS (SELECT FROM pg_policy WHERE polrelid IN ('public.canonical_role_registry'::regclass,
     'public.canonical_role_permissions'::regclass,'public.organization_members'::regclass) AND polcmd IN ('a','w','*'))
 THEN RAISE EXCEPTION 'ADM_EXECUTIVE_ROLE_PREREQUISITES'; END IF;
END $invariants$;

ALTER TABLE public.canonical_role_registry
 DROP CONSTRAINT canonical_role_registry_role_key_check,
 ADD CONSTRAINT canonical_role_registry_role_key_check CHECK (role_key IN (
  'platform_founder','tenant_owner','tenant_admin','manager','member','external','project_director','project_manager','executive_director','finance_director'));
INSERT INTO public.canonical_role_registry (role_key,fr_label,platform_role,rank) VALUES
 ('executive_director','Direction générale',false,0),
 ('finance_director','Direction financière',false,0);
INSERT INTO public.canonical_role_permissions (role_key,module_key,permission_key) VALUES
 ('executive_director','profile','READ'),('executive_director','pilotage','READ'),
 ('finance_director','profile','READ'),('finance_director','finance','READ');

DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'public.current_organization_role(uuid)',$old$WHEN 'user' THEN 'member' WHEN 'external' THEN 'external' END$old$,$new$WHEN 'user' THEN 'member' WHEN 'external' THEN 'external'
       WHEN 'executive_director' THEN CASE WHEN auth.jwt()->>'aal'='aal2'
         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'executive_director' END END
       WHEN 'finance_director' THEN CASE WHEN auth.jwt()->>'aal'='aal2'
         THEN CASE WHEN p6one_session_read.require_active(true) IS NOT NULL THEN 'finance_director' END END END$new$),
  (2,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$OR p_payload->>'role' NOT IN ('admin','manager','member','external')))$old$,$new$OR p_payload->>'role' NOT IN ('admin','manager','member','external','executive_director','finance_director')))$new$),
  (3,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$OR (p_action<>'set_membership_role' AND v_member.role NOT IN ('manager','member','user','external'))$old$,$new$OR (v_member.role IN ('executive_director','finance_director')
      AND (p_scope<>'tenant' OR v_role<>'tenant_owner' OR v_actor IS DISTINCT FROM v_owner))
    OR (p_action<>'set_membership_role' AND v_member.role NOT IN ('manager','member','user','external','executive_director','finance_director'))$new$),
  (4,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$v_member.role NOT IN ('admin','manager','member','user','external')
      OR (p_payload->>'role'='external'$old$,$new$v_member.role NOT IN ('admin','manager','member','user','external','executive_director','finance_director')
      OR (p_payload->>'role' IN ('executive_director','finance_director')
          AND (p_scope<>'tenant' OR v_role<>'tenant_owner' OR v_actor IS DISTINCT FROM v_owner
               OR v_member.role NOT IN ('manager','member','user','executive_director','finance_director')))
      OR (p_payload->>'role'='external'$new$),
  (5,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$IF p_action='archive_membership' THEN
   IF v_member.role NOT IN ('manager','member','user')$old$,$new$IF p_action='archive_membership' THEN
   IF v_member.role NOT IN ('manager','member','user','executive_director','finance_director')$new$),
  (6,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$IF p_action='revoke_membership' THEN
   IF v_member.role NOT IN ('manager','member','user')$old$,$new$IF p_action='revoke_membership' THEN
   IF v_member.role NOT IN ('manager','member','user','executive_director','finance_director')$new$),
  (7,'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)',$old$ELSIF p_action='set_membership_expiry' THEN
   IF v_member.role NOT IN ('manager','member','user')$old$,$new$ELSIF p_action='set_membership_expiry' THEN
   IF v_member.role NOT IN ('manager','member','user','executive_director','finance_director')$new$),
  (8,'public.p6_admin_membership_capabilities(uuid)',$old$'external_role_transition',true,'actions',jsonb_build_array($old$,$new$'external_role_transition',true,
   'executive_role_transition',EXISTS(SELECT FROM public.organizations o WHERE o.id=p_tenant AND o.owner_user_id=auth.uid()),
   'actions',jsonb_build_array($new$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence ASC
 LOOP
  definition:=pg_get_functiondef(change.signature::regprocedure);
  IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_EXECUTIVE_ROLE_ANCHOR_DRIFT %',change.sequence; END IF;
  EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END $patch$;

DO $verify$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('public.current_organization_role(uuid)','c43698decbc6027bb906ad2cc5e408ae'),
   ('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)','15626ff5d9a91a7a11a3ec59f411768c'),
   ('public.p6_admin_membership_capabilities(uuid)','4fe3841201157aebc4074af4e0266274')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
     OR f.prosecdef IS DISTINCT FROM (expected.signature<>'public.p6_admin_membership_capabilities(uuid)')
 ) THEN RAISE EXCEPTION 'ADM_EXECUTIVE_ROLE_RESULT_DRIFT'; END IF;
END $verify$;

COMMIT;
