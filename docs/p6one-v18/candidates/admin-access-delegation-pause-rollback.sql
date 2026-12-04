-- Paused windows stay closed. Audit events and grant data are retained.
-- Before rollback, use the canonical command to reactivate each still-valid
-- pause that must be recovered, or revoke precisely the pauses to retire.
-- A paused grant left in place remains closed after rollback and requires
-- reinstallation of this command or a new, separately authorized grant.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $baseline$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','61b00f7a42ed359a52d16f3781cc6845'),
  ('p6one_admin_access_delegation.managed(uuid,uuid)','c70ac3479a795712b8b6609e10a33ee6'),
  ('p6one_admin_access_delegation.read_grant(uuid,uuid)','a16e0e809653d998bd94f09594652977')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_DELEGATION_PAUSE_ROLLBACK_BASELINE_DRIFT'; END IF;
END
$baseline$;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.read_grant(uuid,uuid)',$before$a.starts_at,a.ends_at,a.revoked_at,a.effect,
     p6one_admin_access_delegation.suspension(a.organization_id,a.id,a.ends_at) AS suspension
   FROM$before$,$after$a.starts_at,a.ends_at,a.revoked_at,a.effect
   FROM$after$),
  (2,'p6one_admin_access_delegation.managed(uuid,uuid)',$before$'can_shorten',true,'can_suspend',true);$before$,$after$'can_shorten',true);$after$),
  (3,'p6one_admin_access_delegation.managed(uuid,uuid)',$before$a.starts_at,a.ends_at,a.revoked_at,a.effect,
     p6one_admin_access_delegation.suspension(a.organization_id,a.id,a.ends_at) AS suspension FROM$before$,$after$a.starts_at,a.ends_at,a.revoked_at,a.effect FROM$after$),
  (4,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ RETURN v_after||jsonb_build_object('suspension',CASE WHEN p_action='suspend'
   THEN jsonb_build_object('suspended_at',v_now,'original_ends_at',v_before->'ends_at') END);
END$before$,$after$ RETURN v_after;
END$after$),
  (5,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (p_action IN ('extend','shorten','reactivate') AND v_permission='APPROVE'$before$,$after$OR (p_action IN ('extend','shorten') AND v_permission='APPROVE'$after$),
  (6,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope$before$,$after$OR (p_action IN ('extend','shorten') AND NOT v_tenant_scope$after$),
  (7,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (p_action IN ('extend','shorten','reactivate') AND v_tenant_scope$before$,$after$OR (p_action IN ('extend','shorten') AND v_tenant_scope$after$),
  (8,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (p_action IN ('extend','shorten','reactivate') AND v_scope='projects.governance'$before$,$after$OR (p_action IN ('extend','shorten') AND v_scope='projects.governance'$after$),
  (9,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (p_action IN ('extend','shorten','reactivate') AND NOT
$before$,$after$OR (p_action IN ('extend','shorten') AND NOT
$after$),
  (10,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$IF p_action IN ('extend','shorten','reactivate') AND NOT EXISTS$before$,$after$IF p_action IN ('extend','shorten') AND NOT EXISTS$after$),
  (11,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ IF p_action<>'create' THEN
   v_suspension:=p6one_admin_access_delegation.suspension(p_tenant,v_grant.id,v_grant.ends_at);
 END IF;
 IF (v_suspension IS NOT NULL AND p_action IN ('suspend','extend','shorten'))
   OR (p_action='suspend' AND (v_grant.starts_at>=v_now OR v_grant.ends_at<=v_now))
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 IF p_action='reactivate' THEN
   IF v_suspension IS NULL OR p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
     OR (NOT v_tenant_scope AND NOT v_business_scope AND NOT EXISTS (
       SELECT FROM public.project_projects p
       WHERE p.organization_id=p_tenant AND p.id=v_scope_id AND p.archived_at IS NULL
     )) OR NOT EXISTS (
     SELECT FROM public.canonical_audit_events a
     WHERE a.organization_id=p_tenant AND a.target_id=v_grant.id AND a.target_type='grant'
       AND a.action_key='admin.access_delegation.create' AND a.result='success'
       AND a.actor_user_id=v_grant.created_by AND a.metadata#>>'{after,user_id}'=v_user::text
       AND a.metadata->>'recipient_role_at_action'=v_recipient.role
       AND a.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from v_recipient.created_at))
       AND a.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from v_recipient.starts_at))
   ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   p_ends_at:=(v_suspension->>'original_ends_at')::timestamptz;
   IF p_ends_at<=v_now THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 END IF;

 IF p_action='suspend' THEN
   UPDATE public.canonical_access_grants SET ends_at=v_now WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
 ELSIF p_action='revoke' THEN
   -- Managed provenance$before$,$after$ IF p_action='revoke' THEN
   -- Managed provenance$after$),
  (12,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR p_action IN ('suspend','revoke')))$before$,$after$OR p_action='revoke'))$after$),
  (13,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (p_action IN ('suspend','reactivate','revoke') AND p_ends_at IS NOT NULL)$before$,$after$OR (p_action='revoke' AND p_ends_at IS NOT NULL)$after$),
  (14,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$p_action NOT IN ('create','extend','shorten','suspend','reactivate','revoke')$before$,$after$p_action NOT IN ('create','extend','shorten','revoke')$after$),
  (15,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ v_business_end timestamptz;
 v_suspension jsonb;
BEGIN$before$,$after$ v_business_end timestamptz;
BEGIN$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_DELEGATION_PAUSE_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
DO $verify$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','117d35fb1f0358bbba426d3241263a9b'),
  ('p6one_admin_access_delegation.managed(uuid,uuid)','7b1b3a7e8f388b3c0e2acf9aca0216dc'),
  ('p6one_admin_access_delegation.read_grant(uuid,uuid)','d3c06e4b5163b19cc8245fc0225c7a74')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_DELEGATION_PAUSE_ROLLBACK_RESULT_DRIFT'; END IF;
END
$verify$;
DROP FUNCTION p6one_admin_access_delegation.suspension(uuid,uuid,timestamptz);
DROP INDEX public.canonical_admin_access_delegation_pause_idx;
COMMIT;
