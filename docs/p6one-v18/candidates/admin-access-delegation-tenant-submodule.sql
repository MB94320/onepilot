-- A common exact tenant-submodule contract for reviewed consumers. First consumer: the personal access register.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('p6one_admin_access_delegation.supported(text,text,text)','44c2e39f9223b9334ab89f07bab50dae'),
     ('p6one_admin_access_delegation.options(uuid)','05231a11e8e2544c37b967d7fe4ea7fa'),
     ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','aedabdcce3342d4a7c1e395134220606'),
     ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','117c9f567496e40628d98961dfa38a10'),
     ('p6one_pilotage_access_registry.canonical_rule_membership(uuid,uuid,uuid)','561402ce7dd8258747bc6a13448022c4'),
     ('p6one_pilotage_access_registry.delegated_view(uuid)','85009ae7b8558b77e6dd03399a9e3abe')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_TENANT_SUBMODULE_DELEGATION_BASELINE_DRIFT'; END IF;
END
$precondition$;

CREATE FUNCTION p6one_admin_access_delegation.tenant_submodule_contracts()
RETURNS TABLE(scope_key text,module_key text,permission_key text,founder_authority_scope text,lifetime interval,recipient_roles text[])
LANGUAGE sql STABLE SET search_path=pg_catalog AS $contract$
 SELECT c.scope_key,c.module_key,c.permission_key,c.founder_authority_scope,c.lifetime,c.recipient_roles
 FROM (VALUES
   ('pilotage.access_sharing','pilotage','READ','accès & partage',interval '2 hours',ARRAY['external','manager','member','user'])
 ) c(scope_key,module_key,permission_key,founder_authority_scope,lifetime,recipient_roles)
 JOIN public.canonical_scope_registry s USING (scope_key)
 JOIN public.canonical_module_registry m USING (module_key)
 JOIN public.canonical_permission_registry p USING (permission_key)
 WHERE s.resource_bound AND m.active
$contract$;

CREATE FUNCTION p6one_admin_access_delegation.tenant_submodule_membership(p_tenant uuid,p_grant uuid,p_user uuid,p_scope text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $membership$
 SELECT EXISTS (
   SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
   JOIN public.canonical_audit_events e ON e.organization_id=p_tenant AND e.target_id=p_grant AND e.target_type='grant'
   JOIN public.organization_members m ON m.organization_id=p_tenant AND m.user_id=p_user
   JOIN public.organizations o ON o.id=p_tenant
   WHERE c.scope_key=p_scope AND m.role=ANY(c.recipient_roles)
     AND e.action_key='admin.access_delegation.create' AND e.result='success'
     AND e.metadata->'after'->>'user_id'=p_user::text AND e.metadata->'after'->>'scope_id'=p_tenant::text
     AND e.metadata->'after'->>'module_key'=c.module_key AND e.metadata->'after'->>'permission_key'=c.permission_key
     AND e.metadata->'after'->>'scope_key'=c.scope_key
     AND e.metadata->>'recipient_role_at_action'=m.role
     AND e.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from m.created_at))
     AND e.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from m.starts_at))
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
     AND m.user_id IS DISTINCT FROM o.owner_user_id
     AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_user)
     AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_user,c.module_key)
 )
$membership$;

CREATE FUNCTION p6one_admin_access_delegation.tenant_submodule_offer(p_tenant uuid,p_recipient uuid,p_scope text,p_scope_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_recipient_end timestamptz;
 v_actor_end timestamptz;
 v_source_end timestamptz;
 v_max_end timestamptz;
 v_contract record;
 v_tuple jsonb;
 v_offers jsonb := '[]'::jsonb;
BEGIN
 SELECT * INTO v_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() WHERE scope_key=p_scope;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_tuple:=jsonb_build_object('module_key',v_contract.module_key,'permission_key',v_contract.permission_key,'scope_key',p_scope);
 IF p_scope_id IS DISTINCT FROM p_tenant OR p_recipient IS NULL OR p_recipient IS NOT DISTINCT FROM v_actor THEN
  RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT m.ends_at INTO v_recipient_end
 FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role=ANY(v_contract.recipient_roles) AND m.user_id IS DISTINCT FROM o.owner_user_id
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,v_contract.module_key)
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_recipient);
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active';
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 v_max_end := least(v_now+v_contract.lifetime,v_actor_end,v_recipient_end);

 IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT CASE WHEN count(*)=CASE WHEN v_contract.permission_key IN ('READ','SHARE') THEN 2 ELSE 3 END THEN min(expires) END INTO v_source_end
  FROM (
   SELECT max(coalesce(g.ends_at,'infinity'::timestamptz)) AS expires
   FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=v_contract.module_key
     AND g.permission_key IN ('READ','SHARE',v_contract.permission_key) AND g.scope_key=p_scope
     AND (g.scope_id IS NULL OR g.scope_id=p_tenant) AND g.effect='allow' AND g.revoked_at IS NULL
     AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
   GROUP BY g.permission_key
  ) sources;
  IF v_source_end IS NULL THEN v_max_end:=v_now;
  ELSE v_max_end:=least(v_max_end,v_source_end); END IF;
 END IF;
 IF v_max_end>v_now AND (p6one_admin_access_delegation.options(p_tenant)->'options') @> jsonb_build_array(v_tuple)
   AND NOT EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id IN (v_actor,p_recipient) AND g.module_key=v_contract.module_key
       AND (g.permission_key IN ('READ',v_contract.permission_key) OR g.user_id=v_actor AND g.permission_key='SHARE')
       AND g.scope_key IN ('tenant',v_contract.founder_authority_scope,p_scope)
       AND (g.scope_id IS NULL OR g.scope_id=p_tenant) AND g.effect='deny' AND g.revoked_at IS NULL
       AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
   ) THEN v_offers:=jsonb_build_array(v_tuple||jsonb_build_object('max_ends_at',v_max_end)); END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key',p_scope,
   'scope_id',p_scope_id,'checked_at',v_now,'options',v_offers);
END
$function$;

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
     ('projects','APPROVE','projects.governance')
   ) AS consumers(module_key,permission_key,scope_key)
   WHERE consumers.module_key=p_module AND consumers.permission_key=p_permission AND consumers.scope_key=p_scope
   UNION ALL SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope)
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
   LEFT JOIN p6one_admin_access_delegation.tenant_submodule_contracts() tc ON tc.scope_key=catalog.scope_key
   WHERE public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,'tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'READ','tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE
     AND (tc.scope_key IS NULL OR (
       public.p6one_authorize(p_tenant,m.module_key,'READ',CASE WHEN public.is_platform_superadmin() THEN tc.founder_authority_scope ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND public.p6one_authorize(p_tenant,m.module_key,'SHARE',CASE WHEN public.is_platform_superadmin() THEN tc.founder_authority_scope ELSE catalog.scope_key END,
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
 IF EXISTS(SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() c WHERE c.scope_key=p_scope) THEN
  RETURN p6one_admin_access_delegation.tenant_submodule_offer(p_tenant,p_recipient,p_scope,p_scope_id);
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
 v_tenant_scope boolean;
 v_tenant_contract record;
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

 SELECT * INTO v_tenant_contract FROM p6one_admin_access_delegation.tenant_submodule_contracts() c WHERE c.scope_key=v_scope;
 v_tenant_scope:=FOUND;
 v_authority_scope := CASE WHEN v_tenant_scope THEN v_scope ELSE 'project' END;
 v_authority_id := v_scope_id;
 IF v_tenant_scope AND public.is_platform_superadmin() IS TRUE THEN
   v_authority_scope := v_tenant_contract.founder_authority_scope;
   v_authority_id := NULL;
 END IF;
 IF v_tenant_scope AND v_scope_id IS DISTINCT FROM p_tenant THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF v_user=v_actor OR v_user=v_owner OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=v_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_recipient FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_user AND (
    m.role IN ('manager','member','user')
    OR (m.role='external' AND ((v_module='projects' AND v_scope='projects.planning')
      OR v_tenant_scope))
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
     OR (p_action IN ('extend','shorten') AND v_tenant_scope
         AND NOT p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,v_grant.id,v_user,v_scope))
     OR (p_action IN ('extend','shorten') AND NOT v_tenant_scope AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten') AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership(p_tenant,v_grant.id,v_user))
     OR p6one_admin_access_delegation.supported(v_module,v_permission,v_scope) IS NOT TRUE
     OR (NOT v_tenant_scope AND NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND ((v_permission<>'APPROVE' AND NOT EXISTS (
            SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.require_live_project
          )) OR p.archived_at IS NULL)))
     OR (v_tenant_scope AND (p_ends_at IS NULL OR p_ends_at>v_now+v_tenant_contract.lifetime OR NOT (v_recipient.role=ANY(v_tenant_contract.recipient_roles))
       OR p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)))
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
     OR (NOT v_tenant_scope AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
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
           OR ((g.scope_key IN ('project',v_scope) OR (v_tenant_scope AND g.scope_key=v_tenant_contract.founder_authority_scope))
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

CREATE OR REPLACE FUNCTION p6one_pilotage_access_registry.canonical_rule_membership(p_tenant uuid, p_grant uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,p_grant,p_user,'pilotage.access_sharing')
$function$;

CREATE OR REPLACE FUNCTION p6one_pilotage_access_registry.delegated_view(p_organization_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_employee uuid;
 v_now timestamptz := statement_timestamp();
 v_submodule constant text := 'accès & partage';
 v_allowed boolean;
 v_denied boolean;
BEGIN
 IF p_organization_id IS NULL OR v_actor IS NULL
   OR NOT p6one_pilotage_access_registry.active_aal2()
   OR NOT EXISTS (
     SELECT FROM public.organization_members m
     WHERE m.organization_id = p_organization_id AND m.user_id = v_actor
       AND m.status = 'active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
       AND m.starts_at <= v_now AND (m.ends_at IS NULL OR m.ends_at > v_now)
       AND lower(btrim(m.role::text)) IN ('owner','admin','direction','manager','member','user','external')
   )
   OR p6one_admin_invite_claim.module_excluded(p_organization_id,v_actor,'pilotage')
   OR NOT p6one_commercial.feature_entitled(p_organization_id,'module.pilotage')
 THEN RETURN false; END IF;

 -- The module role resolver returns ROLE_DENIED before examining grants.
 -- Preserve tenant and exact READ denies even when the actor has no module role.
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id = p_organization_id AND g.user_id = v_actor
     AND g.module_key = 'pilotage' AND g.permission_key = 'READ'
     AND g.scope_key IN ('tenant',v_submodule,'pilotage.access_sharing') AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)
     AND g.effect = 'deny' AND g.revoked_at IS NULL
     AND g.starts_at <= v_now AND (g.ends_at IS NULL OR g.ends_at > v_now)
 ) THEN RETURN false; END IF;

 v_employee := public.current_hr_employee_id(p_organization_id);
 WITH active AS (
  SELECT g.effect,
    EXISTS (SELECT FROM unnest(g.submodule_keys) AS submodule(key)
      WHERE lower(btrim(submodule.key)) = v_submodule) AS exact,
    coalesce(cardinality(g.submodule_keys),0) = 0 AS all_submodules,
    coalesce(cardinality(g.action_keys),0) = 0 AS all_actions,
    EXISTS (SELECT FROM unnest(g.action_keys) AS action(key)
      WHERE lower(btrim(action.key)) = 'view') AS has_view,
    matrix.matches,
    CASE WHEN matrix.matches = 0 THEN lower(btrim(g.access_level))
         ELSE coalesce(matrix.level,lower(btrim(g.access_level))) END AS access_level
  FROM public.platform_access_grants g
  CROSS JOIN LATERAL (
    SELECT count(*) AS matches,
      min(lower(btrim(CASE jsonb_typeof(entry.value)
        WHEN 'string' THEN entry.value #>> '{}'
        WHEN 'object' THEN entry.value ->> 'level'
      END))) AS level
    FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix) = 'object'
      THEN g.permission_matrix ELSE '{}'::jsonb END) AS entry(key,value)
    WHERE lower(btrim(entry.key)) = v_submodule
  ) matrix
  WHERE g.organization_id = p_organization_id
   AND (g.user_id = v_actor OR (g.user_id IS NULL AND g.employee_id = v_employee))
   AND g.module_key = 'pilotage' AND g.status = 'active'
   AND g.archived_at IS NULL AND g.suspended_at IS NULL
   AND (g.starts_at IS NULL OR g.starts_at <= v_now)
   AND (g.ends_at IS NULL OR g.ends_at > v_now)
 )
 SELECT coalesce(bool_or(effect='allow' AND exact AND matches <= 1
     AND (all_actions OR has_view) AND access_level IN ('view','edit','admin')),false),
   coalesce(bool_or(effect='deny' AND (exact OR all_submodules)
     AND (has_view OR all_actions AND (matches > 1 OR access_level IN ('view','edit','admin')))),false)
 INTO v_allowed,v_denied FROM active;

 RETURN NOT v_denied AND (v_allowed OR EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_organization_id AND g.user_id=v_actor AND g.module_key='pilotage'
     AND g.permission_key='READ' AND g.scope_key='pilotage.access_sharing' AND g.scope_id=p_organization_id
     AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND g.ends_at>v_now
     AND p6one_pilotage_access_registry.canonical_rule_membership(g.organization_id,g.id,v_actor)
 ));
END
$function$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.tenant_submodule_contracts(),
 p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid),
 p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
