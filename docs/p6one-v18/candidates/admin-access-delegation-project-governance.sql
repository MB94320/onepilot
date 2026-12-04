-- Add the reviewed Governed Project Records actions to the canonical project delegation.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('p6one_admin_access_delegation.supported(text,text,text)','8a36c1b599acbed84ed62b0df247a9aa'),
     ('p6one_admin_access_delegation.options(uuid)','659c6b99dd68b56e2cae0294300465ef'),
     ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','89cbdca737702da067475b4049e206cb'),
     ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','f20d7e2188ea6ff735e57536bd730e50'),
     ('p6one_delivery.governance_command(uuid,text,uuid,uuid,jsonb,text)','d4ac6253e18e54655ac5424418b53920'),
     ('p6one_delivery.governance_detail(uuid,uuid)','aa714c3414bc1164c4f6e797fe75aa6a'),
     ('p6one_delivery.target_guard(uuid,text,uuid,text)','6388ee332140cbe41934b13fd6111834')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_GOVERNANCE_DELEGATION_BASELINE_DRIFT'; END IF;
END
$precondition$;
INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
 VALUES ('projects.governance','Gouvernance du projet',true) ON CONFLICT (scope_key) DO NOTHING;
DO $scope$
BEGIN
 IF NOT EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='projects.governance'
    AND fr_label='Gouvernance du projet' AND resource_bound)
 THEN RAISE EXCEPTION 'ADM_GOVERNANCE_DELEGATION_SCOPE_DRIFT'; END IF;
END
$scope$;

CREATE FUNCTION p6one_admin_access_delegation.project_consumer_scopes()
RETURNS TABLE(scope_key text, require_live_project boolean, requires_project_read boolean)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $contract$
 SELECT scope_key,require_live_project,requires_project_read
 FROM (VALUES
   ('project',false,false),('projects.planning',false,false),('projects.governance',true,true)
 ) contracts(scope_key,require_live_project,requires_project_read)
 JOIN public.canonical_scope_registry USING(scope_key)
 WHERE resource_bound
$contract$;

-- Derive the remaining validity of the beneficiary's independent exact Project READ.
CREATE FUNCTION p6one_admin_access_delegation.project_read_expiry(p_tenant uuid,p_recipient uuid,p_project uuid)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=pg_catalog AS $eligibility$
 SELECT max(coalesce(g.ends_at,'infinity'::timestamptz))
 FROM public.canonical_access_grants g
 JOIN public.organization_members m ON m.user_id=g.user_id AND m.organization_id=g.organization_id
 JOIN public.canonical_role_permissions rp ON rp.role_key=CASE m.role WHEN 'user' THEN 'member' ELSE m.role END
   AND rp.module_key='projects' AND rp.permission_key='READ'
 WHERE g.organization_id=p_tenant AND g.user_id=p_recipient AND g.module_key='projects' AND g.permission_key='READ'
   AND g.scope_key='project' AND g.scope_id=p_project AND g.effect='allow' AND g.revoked_at IS NULL
   AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,'projects')
   AND NOT EXISTS (
     SELECT FROM public.canonical_access_grants deny
     WHERE deny.organization_id=p_tenant AND deny.user_id=p_recipient AND deny.module_key='projects'
       AND deny.permission_key='READ' AND deny.effect='deny' AND deny.revoked_at IS NULL
       AND deny.starts_at<=statement_timestamp() AND (deny.ends_at IS NULL OR deny.ends_at>statement_timestamp())
       AND ((deny.scope_key='tenant' AND (deny.scope_id IS NULL OR deny.scope_id=p_tenant))
         OR (deny.scope_key='project' AND (deny.scope_id IS NULL OR deny.scope_id=p_project)))
   )
$eligibility$;

CREATE FUNCTION p6one_admin_access_delegation.governance_membership(p_tenant uuid,p_grant uuid,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $membership$
 SELECT EXISTS(
   SELECT FROM public.canonical_audit_events audit
   JOIN public.organization_members m ON m.organization_id=p_tenant AND m.user_id=p_user
   WHERE audit.organization_id=p_tenant AND audit.target_id=p_grant AND audit.target_type='grant'
     AND audit.action_key='admin.access_delegation.create' AND audit.result='success'
     AND audit.metadata->'after'->>'user_id'=p_user::text AND audit.metadata->'after'->>'module_key'='projects'
     AND audit.metadata->'after'->>'scope_key'='projects.governance'
     AND m.role IN ('manager','member','user') AND audit.metadata->>'recipient_role_at_action'=m.role
     AND audit.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from m.created_at))
     AND audit.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from m.starts_at))
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 )
$membership$;

CREATE FUNCTION p6one_delivery.governance_action_guard(p_tenant uuid,p_project uuid,p_action text)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $guard$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=statement_timestamp();
BEGIN
 IF v_actor IS NULL OR p_project IS NULL OR p_action IS NULL OR p_action NOT IN ('WRITE','APPROVE') THEN
   RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='projects' AND g.permission_key=p_action
     AND g.scope_key='projects.governance' AND (g.scope_id IS NULL OR g.scope_id=p_project)
     AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
 ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;

 IF public.p6one_authorize(p_tenant,'projects',p_action,'project',p_project) IS TRUE THEN
   PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,p_action);
   RETURN;
 END IF;

 IF NOT EXISTS (SELECT FROM public.project_projects WHERE organization_id=p_tenant AND id=p_project AND archived_at IS NULL)
    OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR p6one_session_read.require_active(true) IS NULL
    OR public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'projects',p_action,'projects.governance',p_project) IS NOT TRUE
    OR EXISTS (
      SELECT FROM public.canonical_access_grants g
      WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='projects' AND g.permission_key IN ('READ',p_action)
        AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
        AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
          OR (g.scope_key IN ('project','projects.governance') AND (g.scope_id IS NULL OR g.scope_id=p_project)))
    )
    OR NOT EXISTS (
      SELECT FROM public.canonical_access_grants g
      WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='projects' AND g.permission_key=p_action
        AND g.scope_key='projects.governance' AND g.scope_id=p_project
        AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
        AND p6one_admin_access_delegation.governance_membership(p_tenant,g.id,v_actor)
    )
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
END
$guard$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.project_consumer_scopes(),
 p6one_admin_access_delegation.project_read_expiry(uuid,uuid,uuid),
 p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid),
 p6one_delivery.governance_action_guard(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.supported(p_module text, p_permission text, p_scope text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT EXISTS (SELECT FROM (VALUES
     ('projects','READ','project'),
     ('finance','READ','project'),
     ('projects','READ','projects.planning'),
     ('projects','APPROVE','project'),
     ('projects','WRITE','projects.governance'),
     ('projects','APPROVE','projects.governance'),
     ('pilotage','READ','pilotage.access_sharing')
   ) AS consumers(module_key,permission_key,scope_key)
   WHERE consumers.module_key=p_module AND consumers.permission_key=p_permission AND consumers.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry WHERE permission_key=p_permission)
   AND EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key=p_scope AND resource_bound)
   AND EXISTS(SELECT FROM public.canonical_module_registry WHERE module_key=p_module AND active)
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.options(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 RETURN jsonb_build_object('organization_id',p_tenant,'options',coalesce((
   SELECT jsonb_agg(jsonb_build_object('module_key',m.module_key,'permission_key',permission.permission_key,'scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key,permission.permission_key)
   FROM public.canonical_module_registry m
   CROSS JOIN (SELECT scope_key FROM public.canonical_scope_registry WHERE resource_bound) catalog
   JOIN public.canonical_permission_registry permission
     ON p6one_admin_access_delegation.supported(m.module_key,permission.permission_key,catalog.scope_key)
   WHERE public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,'tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'READ','tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE
     AND (catalog.scope_key<>'pilotage.access_sharing' OR (
       public.p6one_authorize(p_tenant,m.module_key,'READ',CASE WHEN public.is_platform_superadmin() THEN 'accès & partage' ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND public.p6one_authorize(p_tenant,m.module_key,'SHARE',CASE WHEN public.is_platform_superadmin() THEN 'accès & partage' ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE))
     AND EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||m.module_key AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
 ),'[]'::jsonb));
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.object_options(p_tenant uuid, p_recipient uuid, p_scope text, p_scope_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_source_role text;
 v_actor_end timestamptz;
 v_recipient_end timestamptz;
 v_result jsonb;
BEGIN
 v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_scope='pilotage.access_sharing' THEN
  RETURN p6one_admin_access_delegation.pilotage_offer(p_tenant,p_recipient,p_scope_id);
 END IF;
 IF p_scope IS NULL OR NOT EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=p_scope) OR p_scope_id IS NULL OR NOT EXISTS (
   SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id
     AND (public.p6one_authorize(p_tenant,'projects','READ','project',p_scope_id) IS TRUE
       OR (p_scope='project' AND public.p6one_authorize(p_tenant,'finance','READ','project',p_scope_id) IS TRUE))
 ) OR NOT EXISTS (
   SELECT FROM public.canonical_scope_registry s WHERE s.scope_key=p_scope AND s.resource_bound
 ) OR p_recipient IS NULL OR p_recipient=v_actor THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now);
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT CASE m.role WHEN 'user' THEN 'member' ELSE m.role END,m.ends_at
 INTO v_source_role,v_recipient_end FROM public.organization_members m
 JOIN public.organizations o ON o.id=m.organization_id
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND (m.role IN ('manager','member','user') OR (m.role='external' AND p_scope='projects.planning'))
   AND m.user_id IS DISTINCT FROM o.owner_user_id AND m.status='active'
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=v_now
   AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_recipient);
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 -- The running command is the source of supported tuples, not the set of registry keys.
 -- A new registry key does not advertise an action without a consumed command contract.
 WITH module_options AS (
   SELECT reviewed.module_key,reviewed.permission_key,reviewed.scope_key,contracts.requires_project_read
   FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
     AS reviewed(module_key text,permission_key text,scope_key text)
   JOIN public.canonical_permission_registry permissions USING (permission_key)
   JOIN p6one_admin_access_delegation.project_consumer_scopes() contracts USING (scope_key)
   WHERE reviewed.scope_key=p_scope
     AND p6one_admin_access_delegation.supported(reviewed.module_key,reviewed.permission_key,reviewed.scope_key)
     AND EXISTS (
       SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=v_source_role AND rp.module_key=reviewed.module_key AND rp.permission_key=reviewed.permission_key
     )
     AND ((reviewed.permission_key<>'APPROVE' AND NOT contracts.require_live_project) OR EXISTS (
       SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id AND p.archived_at IS NULL
     ))
     AND public.p6one_authorize(p_tenant,reviewed.module_key,reviewed.permission_key,'project',p_scope_id) IS TRUE
     AND public.p6one_authorize(p_tenant,reviewed.module_key,'READ','project',p_scope_id) IS TRUE
     AND public.p6one_authorize(p_tenant,reviewed.module_key,'SHARE','project',p_scope_id) IS TRUE
 ), proposed AS (
   SELECT mo.module_key,mo.permission_key,mo.scope_key,
     least(v_actor_end,v_recipient_end,proof.proof_end,next_rule.rule_start,nullif(eligibility.read_end,'infinity'::timestamptz)) AS max_ends_at
   FROM module_options mo
   CROSS JOIN LATERAL (SELECT CASE WHEN mo.requires_project_read THEN
     p6one_admin_access_delegation.project_read_expiry(p_tenant,p_recipient,p_scope_id) ELSE 'infinity'::timestamptz END AS read_end) eligibility
   CROSS JOIN LATERAL (
     SELECT count(*) FILTER (WHERE support.grants>0) AS supported_count,min(support.proof_end) AS proof_end
     FROM (SELECT DISTINCT permission_key FROM unnest(ARRAY['READ','SHARE',mo.permission_key]) permission(permission_key)) required
     CROSS JOIN LATERAL (
       SELECT count(*) AS grants,CASE WHEN bool_or(g.ends_at IS NULL) THEN NULL ELSE max(g.ends_at) END AS proof_end
       FROM public.canonical_access_grants g
       WHERE public.is_platform_superadmin() IS NOT TRUE
         AND g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=mo.module_key
         AND g.permission_key=required.permission_key AND g.scope_key='project'
         AND (g.scope_id IS NULL OR g.scope_id=p_scope_id) AND g.effect='allow'
         AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
         AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
     ) support
   ) proof
   CROSS JOIN LATERAL (
     SELECT min(g.starts_at) AS rule_start FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id IN (p_recipient,v_actor) AND g.module_key=mo.module_key
       AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>v_now)
       AND (
         (g.effect='deny' AND (
             (g.permission_key IN ('READ',mo.permission_key) OR (g.user_id=v_actor AND g.permission_key='SHARE'))
             AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
               OR (g.scope_key IN ('project',p_scope) AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)))))
         OR (g.effect='allow' AND g.user_id=p_recipient AND g.permission_key=mo.permission_key
           AND g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id))
       )
   ) next_rule
   WHERE eligibility.read_end IS NOT NULL AND (public.is_platform_superadmin() IS TRUE OR
     proof.supported_count = CASE WHEN mo.permission_key IN ('READ','SHARE') THEN 2 ELSE 3 END)
 )
 SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.module_key,p.permission_key,p.scope_key),'[]'::jsonb) INTO v_result
 FROM proposed p WHERE p.max_ends_at IS NULL OR p.max_ends_at>v_now;

 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key',p_scope,
   'scope_id',p_scope_id,'checked_at',v_now,'options',v_result);
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.operate(p_tenant uuid, p_action text, p_target uuid, p_reason text, p_module text, p_permission text, p_scope text, p_scope_id uuid, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_owner uuid;
 v_actor_member public.organization_members%ROWTYPE;
 v_recipient public.organization_members%ROWTYPE;
 v_user uuid;
 v_module text;
 v_permission text;
 v_scope text;
 v_authority_scope text;
 v_authority_id uuid;
 v_scope_id uuid;
 v_starts_at timestamptz;
 v_before jsonb;
 v_grant public.canonical_access_grants%ROWTYPE;
 v_after jsonb;
 v_required_read_end timestamptz;
BEGIN
 IF p_tenant IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('create','extend','shorten','revoke')
   OR char_length(btrim(p_reason)) NOT BETWEEN 8 AND 2000 OR p_reason IS NULL
   OR (p_starts_at IS NOT NULL AND NOT isfinite(p_starts_at))
   OR (p_ends_at IS NOT NULL AND NOT isfinite(p_ends_at))
   OR (p_action='create' AND (p_scope_id IS NULL
        OR p6one_admin_access_delegation.supported(p_module,p_permission,p_scope) IS NOT TRUE
        OR (p_starts_at IS NOT NULL AND p_starts_at<v_now)
        OR (p_ends_at IS NOT NULL AND p_ends_at<=coalesce(p_starts_at,v_now))))
   OR (p_action<>'create' AND (p_module IS NOT NULL OR p_permission IS NOT NULL OR p_scope IS NOT NULL
        OR p_scope_id IS NOT NULL OR p_starts_at IS NOT NULL))
   OR (p_action IN ('extend','shorten') AND (p_ends_at IS NULL OR p_ends_at<=v_now))
   OR (p_action='revoke' AND p_ends_at IS NOT NULL)
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 -- Share the tenant lock with membership lifecycle operations.
 SELECT owner_user_id INTO v_owner FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT * INTO v_actor_member
 FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='create' THEN
   v_user := p_target;
   v_module := p_module;
   v_permission := p_permission;
   v_scope := p_scope;
   v_scope_id := p_scope_id;
   v_starts_at := coalesce(p_starts_at,v_now);
 ELSE
   SELECT * INTO v_grant FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.id=p_target AND g.revoked_at IS NULL
     AND g.effect='allow' AND p6one_admin_access_delegation.supported(g.module_key,g.permission_key,g.scope_key)
     AND g.scope_id IS NOT NULL
     AND p6one_admin_access_delegation.provenance(p_tenant,g.id)
   FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
   v_user := v_grant.user_id;
   v_module := v_grant.module_key;
   v_permission := v_grant.permission_key;
   v_scope := v_grant.scope_key;
   v_scope_id := v_grant.scope_id;
   v_starts_at := v_grant.starts_at;
   v_before := jsonb_build_object('starts_at',v_grant.starts_at,'ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at);
 END IF;

 v_authority_scope := CASE WHEN v_scope='pilotage.access_sharing' THEN v_scope ELSE 'project' END;
 v_authority_id := v_scope_id;
 IF v_scope='pilotage.access_sharing' AND public.is_platform_superadmin() IS TRUE THEN
   v_authority_scope := 'accès & partage';
   v_authority_id := NULL;
 END IF;
 IF v_scope='pilotage.access_sharing' AND v_scope_id IS DISTINCT FROM p_tenant THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF v_user=v_actor OR v_user=v_owner OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=v_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_recipient FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_user AND (
    m.role IN ('manager','member','user')
    OR (m.role='external' AND ((v_module='projects' AND v_scope='projects.planning')
      OR (v_module='pilotage' AND v_scope='pilotage.access_sharing')))
   )
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='revoke' THEN
   -- Managed provenance already binds the original grant and object to this tenant.
   -- Removal stays possible after a project, subscription or membership is suspended.
   UPDATE public.canonical_access_grants SET revoked_at=v_now WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
 ELSE
   IF (p_action IN ('extend','shorten') AND v_scope='projects.governance'
         AND NOT p6one_admin_access_delegation.governance_membership(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten') AND v_scope='pilotage.access_sharing'
         AND NOT p6one_pilotage_access_registry.canonical_rule_membership(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten') AND v_scope<>'pilotage.access_sharing' AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten') AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership(p_tenant,v_grant.id,v_user))
     OR p6one_admin_access_delegation.supported(v_module,v_permission,v_scope) IS NOT TRUE
     OR (v_scope<>'pilotage.access_sharing' AND NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND ((v_permission<>'APPROVE' AND NOT EXISTS (
            SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.require_live_project
          )) OR p.archived_at IS NULL)))
     OR (v_scope='pilotage.access_sharing' AND (p_ends_at IS NULL OR p_ends_at>v_now+interval '2 hours' OR v_recipient.role<>'external'))
     OR v_recipient.status IS DISTINCT FROM 'active' OR v_recipient.suspended_at IS NOT NULL OR v_recipient.revoked_at IS NOT NULL
     OR v_recipient.starts_at IS NULL OR v_recipient.starts_at>v_now
     OR (v_recipient.ends_at IS NOT NULL AND (p_ends_at IS NULL OR p_ends_at>v_recipient.ends_at))
     OR (v_actor_member.ends_at IS NOT NULL AND (p_ends_at IS NULL OR p_ends_at>v_actor_member.ends_at))
   THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
   IF public.p6one_authorize(p_tenant,v_module,'READ','tenant',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'SHARE','tenant',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'READ',v_authority_scope,v_authority_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'SHARE',v_authority_scope,v_authority_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,v_permission,v_authority_scope,v_authority_id) IS NOT TRUE
     OR (v_scope<>'pilotage.access_sharing' AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission))
     OR NOT EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||v_module AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN
     v_required_read_end:=p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id);
     IF v_required_read_end IS NULL OR (isfinite(v_required_read_end) AND (p_ends_at IS NULL OR p_ends_at>v_required_read_end))
     THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   -- An ordinary admin must hold each permission independently for the whole window.
   -- This prevents a delegation chain and extension beyond a time-limited source.
   IF public.is_platform_superadmin() IS NOT TRUE AND EXISTS (
     SELECT FROM (SELECT DISTINCT unnest(ARRAY['READ','SHARE',v_permission]) AS permission_key) required
     WHERE NOT EXISTS (
       SELECT FROM public.canonical_access_grants g
       WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=v_module
         AND g.permission_key=required.permission_key AND g.scope_key=v_authority_scope
         AND (g.scope_id IS NULL OR g.scope_id=v_scope_id) AND g.effect='allow'
         AND g.revoked_at IS NULL AND g.starts_at<=v_now
         AND (g.ends_at IS NULL OR (p_ends_at IS NOT NULL AND g.ends_at>=p_ends_at))
         AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
     )
   ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF (p_action='extend' AND (v_grant.ends_at IS NULL OR v_grant.ends_at<=v_now OR p_ends_at<=v_grant.ends_at))
     OR (p_action='shorten' AND (v_grant.starts_at>v_now OR (v_grant.ends_at IS NOT NULL AND p_ends_at>=v_grant.ends_at)))
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   IF EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id IN (v_user,v_actor) AND g.module_key=v_module
       AND ((g.effect='deny' AND (g.permission_key IN ('READ',v_permission)
              OR (g.user_id=v_actor AND g.permission_key='SHARE')))
            OR (g.effect='allow' AND g.permission_key=v_permission))
       AND g.revoked_at IS NULL AND g.id IS DISTINCT FROM v_grant.id
       AND (g.ends_at IS NULL OR g.ends_at>greatest(v_starts_at,v_now))
       AND (p_ends_at IS NULL OR g.starts_at<p_ends_at)
       AND (
         (g.effect='deny' AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
           OR ((g.scope_key IN ('project',v_scope) OR (v_scope='pilotage.access_sharing' AND g.scope_key='accès & partage'))
               AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))))
         OR (g.effect='allow' AND g.user_id=v_user AND g.scope_key=v_scope AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))
       )
   ) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

   IF p_action='create' THEN
     INSERT INTO public.canonical_access_grants
       (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,created_by,reason)
     VALUES (p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id,'allow',v_starts_at,p_ends_at,v_actor,btrim(p_reason))
     RETURNING * INTO STRICT v_grant;
   ELSE
     UPDATE public.canonical_access_grants SET ends_at=p_ends_at WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
   END IF;
 END IF;

 v_after := jsonb_build_object('id',v_grant.id,'organization_id',p_tenant,'user_id',v_grant.user_id,
   'module_key',v_grant.module_key,'permission_key',v_grant.permission_key,'scope_key',v_grant.scope_key,
   'scope_id',v_grant.scope_id,'starts_at',v_grant.starts_at,'ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (v_actor,p_tenant,'admin.access_delegation.'||p_action,'grant',v_grant.id,'success',
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'before',v_before,'after',v_after,
     'recipient_role_at_action',v_recipient.role,'recipient_membership_created_epoch',extract(epoch from v_recipient.created_at),
     'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at)));
 RETURN v_after;
END
$function$;

CREATE OR REPLACE FUNCTION p6one_delivery.governance_command(p_tenant uuid, p_operation text, p_request uuid, p_target uuid, p_payload jsonb, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE item p6one_delivery.project_governance_versions%ROWTYPE;prior p6one_delivery.commands%ROWTYPE;
 project_ref uuid;new_id uuid;doc_id uuid;next_version integer;kind_value text;content_value jsonb;before_value jsonb;body jsonb;outcome jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_tenant IS NULL OR p_request IS NULL OR p_target IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR length(p_payload::text)>90000 OR btrim(coalesce(p_reason,''))='' OR length(p_reason)>2000 OR p_operation IS NULL
 OR p_operation NOT IN ('CREATE_PROJECT_RECORD','REVISE_PROJECT_RECORD','SAVE_PROJECT_RECORD','VALIDATE_PROJECT_RECORD') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation='CREATE_PROJECT_RECORD' THEN project_ref:=p_target;
 ELSE SELECT * INTO item FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND id=p_target;project_ref:=item.project_id;END IF;
 PERFORM p6one_delivery.governance_action_guard(p_tenant,project_ref,CASE WHEN p_operation='VALIDATE_PROJECT_RECORD' THEN 'APPROVE' ELSE 'WRITE' END);
 PERFORM p6one_delivery.lock_target(p_tenant,'project',project_ref);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>p_operation OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 IF p_operation<>'CREATE_PROJECT_RECORD' THEN SELECT * INTO item FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND id=p_target FOR UPDATE;before_value:=to_jsonb(item);END IF;
 IF p_operation IN ('CREATE_PROJECT_RECORD','REVISE_PROJECT_RECORD') THEN
  IF p_operation='CREATE_PROJECT_RECORD' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)x WHERE x NOT IN ('kind','content')) OR p_payload->>'kind' IS NULL OR p_payload->>'kind' NOT IN ('KOM','RDL','RETEX') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   kind_value:=p_payload->>'kind';content_value:=coalesce(p_payload->'content','{}');
   IF EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND project_id=project_ref AND kind=kind_value) THEN RAISE EXCEPTION 'GOVERNANCE_EXISTS_REVISE';END IF;
   INSERT INTO public.platform_document_catalog(organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference,tags)
   VALUES(p_tenant,p6one_delivery.next_number(p_tenant,'document'),kind_value||' · '||(SELECT code FROM public.project_projects WHERE id=project_ref),'projects',CASE WHEN kind_value='RETEX' THEN 'closure' ELSE 'launch' END,'record','JSON','1','draft',project_ref::text,ARRAY['project-governance',kind_value]) RETURNING id INTO doc_id;
  ELSE
   IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   doc_id:=item.document_id;kind_value:=item.kind;content_value:=item.content;
  END IF;
  PERFORM p6one_delivery.governance_validate_content(p_tenant,project_ref,content_value,false);
  SELECT coalesce(max(version),0)+1 INTO next_version FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND project_id=project_ref AND kind=kind_value;
  INSERT INTO public.document_versions(organization_id,document_id,version_number,metadata,classification,status)
  VALUES(p_tenant,doc_id,next_version,jsonb_build_object('projectId',project_ref,'recordKind',kind_value),'internal','ACTIVE') RETURNING id INTO new_id;
  INSERT INTO p6one_delivery.project_governance_versions(id,document_id,organization_id,project_id,kind,version,source_version_id,content,snapshot,created_by,updated_by,reason)
  VALUES(new_id,doc_id,p_tenant,project_ref,kind_value,next_version,item.id,content_value,p6one_delivery.governance_snapshot(p_tenant,project_ref),auth.uid(),auth.uid(),btrim(p_reason));
 ELSE
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)x WHERE x NOT IN ('revision','content'))
  OR jsonb_typeof(p_payload->'revision') IS DISTINCT FROM 'number' OR (p_payload->>'revision')::integer<>item.revision THEN RAISE EXCEPTION 'GOVERNANCE_STALE_REVISION';END IF;
  IF item.status<>'DRAFT' THEN RAISE EXCEPTION 'GOVERNANCE_IMMUTABLE_REVISE';END IF;
  IF p_operation='SAVE_PROJECT_RECORD' THEN
   PERFORM p6one_delivery.governance_validate_content(p_tenant,project_ref,p_payload->'content',false);
   UPDATE p6one_delivery.project_governance_versions SET content=p_payload->'content' WHERE id=item.id;
  ELSE
   IF p_payload?'content' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   PERFORM p6one_delivery.governance_validate_content(p_tenant,project_ref,item.content,true);
   IF item.kind='RETEX' AND btrim(coalesce(item.content->>'lessons',''))='' THEN RAISE EXCEPTION 'GOVERNANCE_INCOMPLETE';END IF;
   UPDATE p6one_delivery.project_governance_versions SET status='VALIDATED',validated_by=auth.uid(),validated_at=statement_timestamp() WHERE id=item.id;
  END IF;
  UPDATE p6one_delivery.project_governance_versions SET revision=revision+1,snapshot=p6one_delivery.governance_snapshot(p_tenant,project_ref),updated_by=auth.uid(),updated_at=statement_timestamp(),reason=btrim(p_reason) WHERE id=item.id;
  new_id:=item.id;
 END IF;
 UPDATE public.platform_document_catalog SET version=v.version::text,status=CASE WHEN v.status='VALIDATED' THEN 'approved' ELSE 'draft' END,updated_at=statement_timestamp()
 FROM p6one_delivery.project_governance_versions v WHERE v.id=new_id AND public.platform_document_catalog.id=v.document_id;
 outcome:=jsonb_build_object('id',new_id);
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,p_operation,body,outcome);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 SELECT auth.uid(),p_tenant,p_operation,'project_record',new_id,'success',jsonb_build_object('projectId',project_ref,'reason',btrim(p_reason),'requestId',p_request,'before',before_value,'after',to_jsonb(v)) FROM p6one_delivery.project_governance_versions v WHERE id=new_id;
 RETURN outcome;
END $function$;

CREATE OR REPLACE FUNCTION p6one_delivery.governance_detail(p_tenant uuid, p_project uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE versions jsonb;can_write boolean:=false;can_approve boolean:=false;closure jsonb;unresolved boolean;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.governance_action_guard(p_tenant,p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.governance_action_guard(p_tenant,p_project,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.kind,v.version DESC),'[]') INTO versions FROM p6one_delivery.project_governance_versions v WHERE organization_id=p_tenant AND project_id=p_project;
 SELECT jsonb_build_object('id',r.id,'decision',r.decision,'score',r.score,'createdAt',r.created_at,'reviewerId',r.reviewer_id,'fresh',r.economic_snapshot=p6one_delivery.project_gate_snapshot(p_tenant,p_project,'CLOSURE')) INTO closure
 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='CLOSURE' ORDER BY r.created_at DESC,r.revision DESC,r.id DESC LIMIT 1;
 unresolved:=p6one_delivery.project_closeout_unresolved(p_tenant,p_project);
 RETURN jsonb_build_object('projectRecordsV1',true,'canWrite',can_write,'canApprove',can_approve,'versions',versions,'currentSnapshot',p6one_delivery.governance_snapshot(p_tenant,p_project),
 'closeout',jsonb_build_object('review',closure,'unresolved',unresolved,'canClose',coalesce(closure->>'decision'='GO' AND (closure->>'fresh')::boolean AND NOT unresolved,false)),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name) FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active AND e.id IN (
   SELECT links.person_id FROM public.project_projects p
   CROSS JOIN LATERAL (VALUES(p.project_manager_employee_id),(p.sponsor_employee_id)) links(person_id)
   WHERE p.organization_id=p_tenant AND p.id=p_project
   UNION
   SELECT t.assignee_employee_id FROM public.project_tasks t
   WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL
   UNION
   SELECT a.employee_id FROM public.project_staffing_assignments a
   WHERE a.organization_id=p_tenant AND a.project_id=p_project
     AND a.assignment_status IN ('planned','confirmed','active','completed')
 )),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status) ORDER BY a.code) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'));
END $function$;

COMMIT;
