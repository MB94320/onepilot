BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE public.canonical_access_grants IN SHARE ROW EXCLUSIVE MODE;
DO $precondition$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants g JOIN public.canonical_audit_events a
  ON a.organization_id=g.organization_id AND a.target_id=g.id
  WHERE g.revoked_at IS NULL AND a.target_type='grant' AND a.action_key='admin.access_delegation.create'
   AND a.result='success' AND a.metadata->'independent_external_staffing'='true'::jsonb)
 THEN RAISE EXCEPTION 'ADM_INDEPENDENT_STAFFING_REVOKE_NEW_GRANTS_FIRST'; END IF;
END
$precondition$;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$OR (public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE
       AND p6one_admin_access_delegation.project_submodule_read(p_organization_id,p_project_id,'resources.staffing') IS NOT TRUE)$before$,$after$OR public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE$after$),
  (2,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$IF v_requires_project_read AND public.p6one_authorize(p_tenant,'projects','READ','project',p_object) IS NOT TRUE
     AND (p_scope<>'resources.staffing' OR p6one_admin_access_delegation.project_submodule_read(p_tenant,p_object,p_scope) IS NOT TRUE)$before$,$after$IF v_requires_project_read AND public.p6one_authorize(p_tenant,'projects','READ','project',p_object) IS NOT TRUE$after$),
  (3,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$AND p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,g.user_id,c.module_key,p_scope,p_project)
      AND ((p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project) IS NOT NULL
          AND NOT p6one_admin_access_delegation.staffing_independent_marker(p_tenant,g.id)
          AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE)
       OR (p_scope='resources.staffing' AND p6one_commercial.feature_entitled(p_tenant,'module.projects')
          AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,auth.uid(),'projects')
          AND coalesce(p6one_admin_access_delegation.staffing_project_deny_start(p_tenant,g.created_by,auth.uid(),p_project),'infinity'::timestamptz)>statement_timestamp()
          AND p6one_admin_access_delegation.staffing_independent_source(p_tenant,g.id,g.user_id,p_project)))$before$,$after$AND p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,g.user_id,c.module_key,p_scope,p_project)$after$),
  (4,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$AND auth.jwt()->>'aal'='aal2'
   AND p6one_session_read.require_active(true) IS NOT NULL
   AND p6one_commercial.feature_entitled(p_tenant,'module.'||c.module_key)
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())$before$,$after$AND auth.jwt()->>'aal'='aal2'
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE
   AND p6one_session_read.require_active(true) IS NOT NULL
   AND p6one_commercial.feature_entitled(p_tenant,'module.'||c.module_key)
   AND p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project) IS NOT NULL
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())$after$),
  (5,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at))
   || CASE WHEN v_independent_staffing AND p_action='create' THEN jsonb_build_object(
     'independent_external_staffing',true,'staffing_issuer_role',v_actor_member.role,
     'staffing_issuer_created_epoch',extract(epoch from v_actor_member.created_at),
     'staffing_issuer_started_epoch',extract(epoch from v_actor_member.starts_at),
     'staffing_issuer_platform',public.is_platform_superadmin()) ELSE '{}'::jsonb END);$before$,$after$'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at)));$after$),
  (6,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$v_required_read_end:=CASE WHEN v_independent_staffing
       THEN p6one_admin_access_delegation.staffing_independent_cap(p_tenant,v_user,v_scope_id)
       WHEN v_scope='resources.staffing' THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)$before$,$after$v_required_read_end:=CASE WHEN v_scope='resources.staffing'
       THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)$after$),
  (7,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$   IF v_scope='resources.staffing' AND v_module='resources' AND v_permission='READ' AND v_recipient.role='external' THEN
     v_independent_staffing:=CASE WHEN p_action='create' THEN
       p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id) IS NULL
     ELSE p6one_admin_access_delegation.staffing_independent_marker(p_tenant,v_grant.id) END;
     IF v_independent_staffing AND p_action<>'create'
       AND (v_grant.created_by<>v_actor OR NOT p6one_admin_access_delegation.staffing_independent_source(p_tenant,v_grant.id,v_user,v_scope_id))
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN$before$,$after$   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN$after$),
  (8,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ v_suspension jsonb;
 v_independent_staffing boolean:=false;$before$,$after$ v_suspension jsonb;$after$),
  (9,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$THEN coalesce(p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,p_recipient,p_scope_id),
         p6one_admin_access_delegation.staffing_independent_cap(p_tenant,p_recipient,p_scope_id))$before$,$after$THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,p_recipient,p_scope_id)$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_INDEPENDENT_STAFFING_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
DO $verify$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','dec465228a39e0fcb3640aae67e0e31b'),
  ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','8a137dfe0574afa7b013dbc8c4238d3f'),
  ('p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)','e8879e6ec6a7332df536e5abb3d9f77f'),
  ('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)','dd1ceceedacce06349e3df7daaebfd66'),
  ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','dd7388c4dcf22b7ddd95512b5a30b2f9'),
  ('p6one_admin_access_delegation.staffing_project_read_expiry(uuid,uuid,uuid)','e2fb1551e79edc85338afe052e40f2dc')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 THEN RAISE EXCEPTION 'ADM_INDEPENDENT_STAFFING_BASELINE_DRIFT'; END IF;
END
$verify$;
DROP FUNCTION p6one_admin_access_delegation.staffing_independent_source(uuid,uuid,uuid,uuid),
 p6one_admin_access_delegation.staffing_independent_marker(uuid,uuid),
 p6one_admin_access_delegation.staffing_independent_cap(uuid,uuid,uuid),p6one_admin_access_delegation.staffing_project_deny_start(uuid,uuid,uuid,uuid);
COMMIT;
