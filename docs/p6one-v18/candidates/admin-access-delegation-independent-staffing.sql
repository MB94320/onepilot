-- Allow the existing exact Staffing aggregate without granting generic Project READ.
-- Install after the exact-object candidate; the legacy mode and rights remain intact.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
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

-- An explicit READ restriction on the project or parent applies to the aggregate.
CREATE FUNCTION p6one_admin_access_delegation.staffing_project_deny_start(p_tenant uuid,p_actor uuid,p_recipient uuid,p_project uuid)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT min(g.starts_at) FROM public.canonical_access_grants g
 WHERE g.organization_id=p_tenant AND g.user_id IN (p_actor,p_recipient)
   AND g.module_key='projects' AND g.permission_key='READ' AND g.effect='deny' AND g.revoked_at IS NULL
   AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
     OR (g.scope_key='project' AND (g.scope_id IS NULL OR g.scope_id=p_project)))
$fn$;

-- Derive the ceiling from the signed issuer's independent Project READ plus
-- the same recipient and lease constraints as the existing Staffing command.
CREATE FUNCTION p6one_admin_access_delegation.staffing_independent_cap(p_tenant uuid,p_recipient uuid,p_project uuid)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 WITH cap AS (
  SELECT least(statement_timestamp()+interval '2 hours',m.ends_at,issuer.ends_at,
   CASE WHEN public.is_platform_superadmin() IS TRUE THEN 'infinity'::timestamptz ELSE proof.ends_at END,
   p6one_admin_access_delegation.staffing_project_deny_start(p_tenant,auth.uid(),p_recipient,p_project)) AS ends_at
  FROM public.organization_members m
  JOIN public.organization_members issuer ON issuer.organization_id=m.organization_id AND issuer.user_id=auth.uid()
  CROSS JOIN LATERAL (
   SELECT max(coalesce(g.ends_at,'infinity'::timestamptz)) AS ends_at FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=auth.uid() AND g.module_key='projects'
     AND g.permission_key='READ' AND g.scope_key='project' AND g.scope_id=p_project
     AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
     AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp()) AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
  ) proof
  WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role='external' AND m.status='active'
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp()
   AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   AND (public.is_platform_superadmin() IS TRUE OR proof.ends_at IS NOT NULL)
   AND issuer.status='active' AND issuer.suspended_at IS NULL AND issuer.revoked_at IS NULL
   AND issuer.starts_at<=statement_timestamp() AND (issuer.ends_at IS NULL OR issuer.ends_at>statement_timestamp())
   AND auth.jwt()->>'aal'='aal2' AND p6one_session_read.require_active(true) IS NOT NULL
   AND p6one_admin_access_delegation.business_object_exists(p_tenant,'active_project',p_project)
   AND p6one_commercial.feature_entitled(p_tenant,'module.projects')
   AND p6one_commercial.feature_entitled(p_tenant,'module.resources')
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'projects')
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'resources')
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,'resources.staffing',p_recipient)
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,'resources.staffing',auth.uid())
 )
 SELECT ends_at FROM cap WHERE ends_at>statement_timestamp()
$fn$;

-- Only the audit receipt of the existing command marks the independent grant.
CREATE FUNCTION p6one_admin_access_delegation.staffing_independent_marker(p_tenant uuid,p_grant uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT EXISTS (SELECT FROM public.canonical_audit_events a
  WHERE a.organization_id=p_tenant AND a.target_id=p_grant AND a.target_type='grant'
   AND a.action_key='admin.access_delegation.create' AND a.result='success'
   AND a.metadata->'independent_external_staffing'='true'::jsonb)
$fn$;

CREATE FUNCTION p6one_admin_access_delegation.staffing_independent_source(p_tenant uuid,p_grant uuid,p_user uuid,p_project uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT EXISTS (
  SELECT FROM public.canonical_audit_events a
  JOIN public.organization_members issuer ON issuer.organization_id=p_tenant AND issuer.user_id=a.actor_user_id
  JOIN public.canonical_access_grants g ON g.organization_id=a.organization_id AND g.id=a.target_id
  WHERE a.organization_id=p_tenant AND a.target_id=p_grant AND a.target_type='grant'
   AND a.action_key='admin.access_delegation.create' AND a.result='success' AND a.actor_user_id=g.created_by
   AND a.metadata->'independent_external_staffing'='true'::jsonb
   AND a.metadata#>>'{after,user_id}'=p_user::text AND a.metadata#>>'{after,organization_id}'=p_tenant::text
   AND a.metadata#>>'{after,module_key}'='resources' AND a.metadata#>>'{after,permission_key}'='READ'
   AND a.metadata#>>'{after,scope_key}'='resources.staffing' AND a.metadata#>>'{after,scope_id}'=p_project::text
   AND issuer.role IN ('owner','admin','tenant_owner','tenant_admin') AND issuer.status='active'
   AND a.metadata->>'staffing_issuer_role'=issuer.role
   AND a.metadata->'staffing_issuer_created_epoch'=to_jsonb(extract(epoch from issuer.created_at))
   AND a.metadata->'staffing_issuer_started_epoch'=to_jsonb(extract(epoch from issuer.starts_at))
   AND issuer.suspended_at IS NULL AND issuer.revoked_at IS NULL AND issuer.starts_at<=statement_timestamp()
   AND (issuer.ends_at IS NULL OR (issuer.ends_at>statement_timestamp() AND g.ends_at<=issuer.ends_at))
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,issuer.user_id,'projects')
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,issuer.user_id,'resources')
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,'resources.staffing',issuer.user_id)
   AND CASE WHEN a.metadata->'staffing_issuer_platform'='true'::jsonb THEN
     EXISTS(SELECT FROM public.platform_superadmins s WHERE s.user_id=issuer.user_id)
   ELSE NOT EXISTS (
    SELECT FROM (VALUES ('projects','READ'),('resources','READ'),('resources','SHARE')) required(module_key,permission_key)
    WHERE NOT EXISTS (
     SELECT FROM public.canonical_role_permissions rp
     WHERE rp.role_key=CASE issuer.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE issuer.role END
      AND rp.module_key=required.module_key AND rp.permission_key=required.permission_key
    ) OR NOT EXISTS (
     SELECT FROM public.canonical_access_grants support WHERE support.organization_id=p_tenant
      AND support.user_id=issuer.user_id AND support.module_key=required.module_key AND support.permission_key=required.permission_key
      AND support.scope_key='project' AND (support.scope_id=p_project OR (required.module_key='resources' AND support.scope_id IS NULL))
      AND support.effect='allow' AND support.revoked_at IS NULL AND support.starts_at<=statement_timestamp()
      AND (support.ends_at IS NULL OR (support.ends_at>statement_timestamp() AND support.ends_at>=g.ends_at))
      AND NOT p6one_admin_access_delegation.provenance(p_tenant,support.id)
    ) OR EXISTS (
     SELECT FROM public.canonical_access_grants deny WHERE deny.organization_id=p_tenant
      AND deny.user_id=issuer.user_id AND deny.module_key=required.module_key AND deny.permission_key=required.permission_key
      AND deny.effect='deny' AND deny.revoked_at IS NULL AND deny.starts_at<=statement_timestamp()
      AND (deny.ends_at IS NULL OR deny.ends_at>statement_timestamp())
      AND ((deny.scope_key='tenant' AND (deny.scope_id IS NULL OR deny.scope_id=p_tenant))
       OR ((deny.scope_key='project' OR (required.module_key='resources' AND deny.scope_key='resources.staffing'))
         AND (deny.scope_id IS NULL OR deny.scope_id=p_project)))
    )
   ) END
 )
$fn$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.staffing_project_deny_start(uuid,uuid,uuid,uuid),
 p6one_admin_access_delegation.staffing_independent_cap(uuid,uuid,uuid),
 p6one_admin_access_delegation.staffing_independent_marker(uuid,uuid),
 p6one_admin_access_delegation.staffing_independent_source(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,p_recipient,p_scope_id)$before$,$after$THEN coalesce(p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,p_recipient,p_scope_id),
         p6one_admin_access_delegation.staffing_independent_cap(p_tenant,p_recipient,p_scope_id))$after$),
  (2,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$ v_suspension jsonb;$before$,$after$ v_suspension jsonb;
 v_independent_staffing boolean:=false;$after$),
  (3,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN$before$,$after$   IF v_scope='resources.staffing' AND v_module='resources' AND v_permission='READ' AND v_recipient.role='external' THEN
     v_independent_staffing:=CASE WHEN p_action='create' THEN
       p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id) IS NULL
     ELSE p6one_admin_access_delegation.staffing_independent_marker(p_tenant,v_grant.id) END;
     IF v_independent_staffing AND p_action<>'create'
       AND (v_grant.created_by<>v_actor OR NOT p6one_admin_access_delegation.staffing_independent_source(p_tenant,v_grant.id,v_user,v_scope_id))
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN$after$),
  (4,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$v_required_read_end:=CASE WHEN v_scope='resources.staffing'
       THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)$before$,$after$v_required_read_end:=CASE WHEN v_independent_staffing
       THEN p6one_admin_access_delegation.staffing_independent_cap(p_tenant,v_user,v_scope_id)
       WHEN v_scope='resources.staffing' THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)$after$),
  (5,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at)));$before$,$after$'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at))
   || CASE WHEN v_independent_staffing AND p_action='create' THEN jsonb_build_object(
     'independent_external_staffing',true,'staffing_issuer_role',v_actor_member.role,
     'staffing_issuer_created_epoch',extract(epoch from v_actor_member.created_at),
     'staffing_issuer_started_epoch',extract(epoch from v_actor_member.starts_at),
     'staffing_issuer_platform',public.is_platform_superadmin()) ELSE '{}'::jsonb END);$after$),
  (6,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$AND auth.jwt()->>'aal'='aal2'
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE
   AND p6one_session_read.require_active(true) IS NOT NULL
   AND p6one_commercial.feature_entitled(p_tenant,'module.'||c.module_key)
   AND p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project) IS NOT NULL
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())$before$,$after$AND auth.jwt()->>'aal'='aal2'
   AND p6one_session_read.require_active(true) IS NOT NULL
   AND p6one_commercial.feature_entitled(p_tenant,'module.'||c.module_key)
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())$after$),
  (7,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$AND p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,g.user_id,c.module_key,p_scope,p_project)$before$,$after$AND p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,g.user_id,c.module_key,p_scope,p_project)
      AND ((p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,auth.uid(),p_project) IS NOT NULL
          AND NOT p6one_admin_access_delegation.staffing_independent_marker(p_tenant,g.id)
          AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE)
       OR (p_scope='resources.staffing' AND p6one_commercial.feature_entitled(p_tenant,'module.projects')
          AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,auth.uid(),'projects')
          AND coalesce(p6one_admin_access_delegation.staffing_project_deny_start(p_tenant,g.created_by,auth.uid(),p_project),'infinity'::timestamptz)>statement_timestamp()
          AND p6one_admin_access_delegation.staffing_independent_source(p_tenant,g.id,g.user_id,p_project)))$after$),
  (8,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$IF v_requires_project_read AND public.p6one_authorize(p_tenant,'projects','READ','project',p_object) IS NOT TRUE$before$,$after$IF v_requires_project_read AND public.p6one_authorize(p_tenant,'projects','READ','project',p_object) IS NOT TRUE
     AND (p_scope<>'resources.staffing' OR p6one_admin_access_delegation.project_submodule_read(p_tenant,p_object,p_scope) IS NOT TRUE)$after$),
  (9,'p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)',$before$OR public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE$before$,$after$OR (public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE
       AND p6one_admin_access_delegation.project_submodule_read(p_organization_id,p_project_id,'resources.staffing') IS NOT TRUE)$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_INDEPENDENT_STAFFING_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
COMMIT;
