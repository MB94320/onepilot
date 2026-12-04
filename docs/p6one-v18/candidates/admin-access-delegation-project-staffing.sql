-- Project staffing uses the same restricted NEXA fixture as the original capacity reader.
-- The contract is the single source for the offer, grant operation and reader.
-- General rollout requires an independently qualified project and HR data perimeter.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('p6one_admin_access_delegation.supported(text,text,text)','82f1ef0994ac6f622a00a829db9177b4'),
     ('p6one_admin_access_delegation.project_consumer_scopes()','2e0ba8e0451d8e68f798e3e8ce83c778'),
     ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','ef0a68ad006160c9513f09e5513bee34'),
     ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','c6249d0920b4e9eeb5b0e6210ac1404a'),
     ('p6one_project_capacity_private.staffing_capacity(uuid,uuid,date,date)','f8f5ba222e79c5edbaf57154860ec191')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PROJECT_STAFFING_SCOPE_BASELINE_DRIFT'; END IF;
END
$verify$;

INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
 VALUES ('resources.staffing','Staffing du projet',true) ON CONFLICT (scope_key) DO NOTHING;
DO $scope$
BEGIN
 IF NOT EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='resources.staffing'
   AND fr_label='Staffing du projet' AND resource_bound)
 THEN RAISE EXCEPTION 'ADM_PROJECT_STAFFING_SCOPE_DRIFT'; END IF;
END
$scope$;

CREATE FUNCTION p6one_admin_access_delegation.project_submodule_contracts()
RETURNS TABLE(scope_key text,module_key text,permission_key text,organization_id uuid,project_id uuid,lifetime interval,legacy_submodule text)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $contract$
 SELECT c.scope_key,c.module_key,c.permission_key,c.organization_id,c.project_id,c.lifetime,c.legacy_submodule
 FROM (VALUES ('resources.staffing','resources','READ',
   'd3600000-0000-4000-8002-000000000000'::uuid,'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid,interval '2 hours','charge'))
 c(scope_key,module_key,permission_key,organization_id,project_id,lifetime,legacy_submodule)
 JOIN public.canonical_scope_registry s USING (scope_key)
 JOIN public.canonical_module_registry m USING (module_key)
 JOIN public.canonical_permission_registry p USING (permission_key)
 WHERE s.resource_bound AND m.active
$contract$;

CREATE FUNCTION p6one_admin_access_delegation.project_submodule_membership(
 p_tenant uuid,p_grant uuid,p_user uuid,p_module text,p_scope text,p_project uuid
) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $membership$
 SELECT EXISTS(
  SELECT FROM public.canonical_audit_events a
  JOIN public.organization_members m ON m.organization_id=p_tenant AND m.user_id=p_user
  JOIN public.organizations o ON o.id=p_tenant
  WHERE a.organization_id=p_tenant AND a.target_id=p_grant AND a.target_type='grant'
   AND a.action_key='admin.access_delegation.create' AND a.result='success'
   AND a.metadata->'after'->>'user_id'=p_user::text AND a.metadata->'after'->>'module_key'=p_module
   AND a.metadata->'after'->>'scope_key'=p_scope AND a.metadata->'after'->>'scope_id'=p_project::text
   AND m.role IN ('manager','member','user') AND a.metadata->>'recipient_role_at_action'=m.role
   AND a.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from m.created_at))
   AND a.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from m.starts_at))
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   AND p_user IS DISTINCT FROM o.owner_user_id AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_user)
   AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_user,p_module)
 )
$membership$;

CREATE FUNCTION p6one_admin_access_delegation.project_submodule_veto(p_tenant uuid,p_project uuid,p_scope text,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $veto$
 SELECT EXISTS (
  SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
  WHERE c.scope_key=p_scope AND c.organization_id=p_tenant AND c.project_id=p_project
   AND (EXISTS (
     SELECT FROM public.canonical_access_grants d
     WHERE d.organization_id=p_tenant AND d.user_id=p_user AND d.module_key=c.module_key
      AND d.permission_key=c.permission_key AND d.effect='deny' AND d.revoked_at IS NULL
      AND d.starts_at<=statement_timestamp() AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
      AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_tenant))
        OR (d.scope_key IN ('project',p_scope) AND (d.scope_id IS NULL OR d.scope_id=p_project)))
   ) OR EXISTS (
     SELECT FROM public.platform_access_grants d
     WHERE d.organization_id=p_tenant AND
       (d.user_id=p_user OR (d.user_id IS NULL AND EXISTS (
         SELECT FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.user_id=p_user AND e.id=d.employee_id
       )))
      AND d.module_key IN ('hr',c.module_key) AND d.effect='deny' AND d.status='active'
      AND d.suspended_at IS NULL AND d.archived_at IS NULL
      AND (d.starts_at IS NULL OR d.starts_at<=statement_timestamp()) AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
      AND (coalesce(cardinality(d.submodule_keys),0)=0 OR c.legacy_submodule=ANY(d.submodule_keys))
      AND (coalesce(cardinality(d.action_keys),0)=0 OR d.action_keys&&ARRAY['view','read'])
   ))
 )
$veto$;

CREATE FUNCTION p6one_admin_access_delegation.project_submodule_read(p_tenant uuid,p_project uuid,p_scope text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $read$
 SELECT EXISTS (
  SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
  WHERE c.scope_key=p_scope AND c.organization_id=p_tenant AND c.project_id=p_project
   AND p6one_session_read.require_active(true) IS NOT NULL
   AND p6one_commercial.feature_entitled(p_tenant,'module.'||c.module_key)
   AND p6one_admin_access_delegation.project_read_expiry(p_tenant,auth.uid(),p_project) IS NOT NULL
   AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_project,p_scope,auth.uid())
   AND EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=auth.uid() AND g.module_key=c.module_key AND g.permission_key=c.permission_key
      AND g.scope_key=p_scope AND g.scope_id=p_project AND g.effect='allow' AND g.revoked_at IS NULL
      AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
      AND p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,g.user_id,c.module_key,p_scope,p_project)
   )
 )
$read$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.project_submodule_contracts(),
 p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid),
 p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid),
 p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;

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
   UNION ALL SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope
   UNION ALL SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry WHERE permission_key=p_permission)
   AND EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key=p_scope AND resource_bound)
   AND EXISTS(SELECT FROM public.canonical_module_registry WHERE module_key=p_module AND active)
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.project_consumer_scopes()
 RETURNS TABLE(scope_key text, require_live_project boolean, requires_project_read boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT scope_key,require_live_project,requires_project_read
 FROM (
   VALUES ('project',false,false),('projects.planning',false,false),('projects.governance',true,true)
   UNION ALL SELECT scope_key,true,true FROM p6one_admin_access_delegation.project_submodule_contracts()
 ) contracts(scope_key,require_live_project,requires_project_read)
 JOIN public.canonical_scope_registry USING(scope_key)
 WHERE resource_bound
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
   SELECT reviewed.module_key,reviewed.permission_key,reviewed.scope_key, scoped.lifetime,contracts.requires_project_read
   FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
     AS reviewed(module_key text,permission_key text,scope_key text)
   JOIN public.canonical_permission_registry permissions USING (permission_key)
   JOIN p6one_admin_access_delegation.project_consumer_scopes() contracts USING (scope_key)
   LEFT JOIN p6one_admin_access_delegation.project_submodule_contracts() scoped
     ON scoped.module_key=reviewed.module_key AND scoped.permission_key=reviewed.permission_key AND scoped.scope_key=reviewed.scope_key
   WHERE reviewed.scope_key=p_scope
     AND (scoped.scope_key IS NULL OR (scoped.organization_id=p_tenant AND scoped.project_id=p_scope_id
          AND NOT p6one_admin_invite_claim.module_excluded(p_tenant,p_recipient,scoped.module_key)
          AND NOT p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_scope_id,p_scope,p_recipient)))
     AND p6one_admin_access_delegation.supported(reviewed.module_key,reviewed.permission_key,reviewed.scope_key)
     AND (scoped.scope_key IS NOT NULL OR EXISTS (
       SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=v_source_role AND rp.module_key=reviewed.module_key AND rp.permission_key=reviewed.permission_key
     ))
     AND ((reviewed.permission_key<>'APPROVE' AND NOT contracts.require_live_project) OR EXISTS (
       SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id AND p.archived_at IS NULL
     ))
     AND public.p6one_authorize(p_tenant,reviewed.module_key,reviewed.permission_key,'project',p_scope_id) IS TRUE
     AND public.p6one_authorize(p_tenant,reviewed.module_key,'READ','project',p_scope_id) IS TRUE
     AND public.p6one_authorize(p_tenant,reviewed.module_key,'SHARE','project',p_scope_id) IS TRUE
 ), proposed AS (
   SELECT mo.module_key,mo.permission_key,mo.scope_key,
     least(v_actor_end,v_recipient_end,proof.proof_end,next_rule.rule_start,nullif(eligibility.read_end,'infinity'::timestamptz),v_now+mo.lifetime) AS max_ends_at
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
 v_project_contract record;
 v_project_submodule boolean;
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
 SELECT * INTO v_project_contract FROM p6one_admin_access_delegation.project_submodule_contracts() c
  WHERE c.module_key=v_module AND c.permission_key=v_permission AND c.scope_key=v_scope;
 v_project_submodule:=FOUND;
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
   IF (v_project_submodule AND (
         p_tenant<>v_project_contract.organization_id OR v_scope_id<>v_project_contract.project_id
         OR p_ends_at IS NULL OR p_ends_at>v_now+v_project_contract.lifetime
         OR p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
         OR p6one_admin_access_delegation.project_submodule_veto(p_tenant,v_scope_id,v_scope,v_user)
         OR (p_action IN ('extend','shorten') AND NOT
           p6one_admin_access_delegation.project_submodule_membership(p_tenant,v_grant.id,v_user,v_module,v_scope,v_scope_id))))
     OR (p_action IN ('extend','shorten') AND v_scope='projects.governance'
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
     OR (NOT v_tenant_scope AND NOT v_project_submodule AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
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

CREATE OR REPLACE FUNCTION p6one_project_capacity_private.staffing_capacity(p_organization_id uuid, p_project_id uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
        allowed_project boolean := EXISTS (
          SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
          WHERE c.scope_key='resources.staffing' AND c.organization_id=p_organization_id AND c.project_id=p_project_id
        );
        founder_demo boolean := coalesce(public.is_platform_superadmin(),false)
          AND (auth.jwt()->>'aal') IS NOT DISTINCT FROM 'aal2'
          AND allowed_project
          AND p_from IS NOT DISTINCT FROM date '2027-03-01'
          AND p_to IS NOT DISTINCT FROM date '2027-03-05';
BEGIN
 IF p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to)
    OR p_from<DATE '1900-01-01' OR p_to>DATE '9999-12-31' OR p_to<p_from OR p_to-p_from>92 THEN
  RAISE EXCEPTION 'RESOURCE_HORIZON_UNAVAILABLE' USING ERRCODE='22023';
 END IF;
 -- The current hosted rollout is restricted to the authorized synthetic project.
 IF NOT allowed_project
    OR auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
    OR (public.is_platform_superadmin() IS NOT FALSE AND NOT founder_demo)
    OR (NOT founder_demo AND NOT EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id=p_organization_id AND m.user_id=auth.uid()
        AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    ))
    OR NOT EXISTS (
      SELECT 1 FROM public.project_projects p WHERE p.id=p_project_id AND p.organization_id=p_organization_id AND p.archived_at IS NULL
    )
    OR public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE
    OR p6one_admin_access_delegation.project_submodule_veto(p_organization_id,p_project_id,'resources.staffing',auth.uid())
 THEN RAISE EXCEPTION 'RESOURCE_READ_DENIED' USING ERRCODE='42501'; END IF;

 IF public.p6one_authorize(p_organization_id,'resources','READ') IS NOT TRUE THEN
   IF founder_demo OR NOT p6one_admin_access_delegation.project_submodule_read(p_organization_id,p_project_id,'resources.staffing') THEN
     RAISE EXCEPTION 'RESOURCE_READ_DENIED' USING ERRCODE='42501';
   END IF;
   WITH project_bookings AS MATERIALIZED (
  SELECT a.id,a.staffing_need_id,a.planned_hours,a.start_date,a.end_date
  FROM public.project_staffing_assignments a
  WHERE a.organization_id=p_organization_id AND a.project_id=p_project_id
   AND a.assignment_status IN ('planned','confirmed','active')
   AND a.start_date<=p_to AND a.end_date>=p_from
  LIMIT 1001
 ), undercoverage AS (
  SELECT CASE WHEN count(*) FILTER (WHERE n.requested_hours IS NULL OR n.requested_hours<0 OR n.start_date<p_from OR n.end_date>p_to OR linked.partial)>0
   THEN NULL ELSE coalesce(sum(greatest(n.requested_hours-linked.hours,0)),0) END AS hours
  FROM public.project_staffing_needs n
  CROSS JOIN LATERAL (SELECT coalesce(sum(a.planned_hours),0) AS hours,
    coalesce(bool_or(a.planned_hours IS NULL OR a.planned_hours<0 OR a.start_date<p_from OR a.end_date>p_to),false) AS partial
    FROM project_bookings a WHERE a.staffing_need_id=n.id) linked
  WHERE n.organization_id=p_organization_id AND n.project_id=p_project_id
   AND n.staffing_status IN ('draft','open','requested','approved','partially_staffed','staffed','in_progress','planned','active')
   AND n.start_date<=p_to AND n.end_date>=p_from
 )
   SELECT jsonb_build_object('periodStart',p_from,'periodEnd',p_to,'scope','project_staffing',
     'status', CASE WHEN count(a.id)>1000 THEN 'unavailable'
         WHEN count(a.id)>0 AND count(planned_hours)=count(a.id) AND min(planned_hours)>=0
           AND bool_and(start_date>=p_from AND end_date<=p_to) AND u.hours IS NOT NULL THEN 'complete'
         WHEN count(a.id)=0 AND u.hours=0 THEN 'empty'
         ELSE 'partial' END,
     'assignedHours',CASE WHEN count(a.id)=count(planned_hours)
            AND coalesce(min(planned_hours),0)>=0 AND coalesce(bool_and(start_date>=p_from AND end_date<=p_to),true)
           THEN coalesce(sum(planned_hours),0) END,'undercoverageHours',u.hours)
   INTO result FROM undercoverage u LEFT JOIN project_bookings a ON true GROUP BY u.hours;
   IF result->>'status'='unavailable' THEN
     RAISE EXCEPTION 'RESOURCE_PROJECTION_INCOMPLETE' USING ERRCODE='54000';
   END IF;
   RETURN result;
 END IF;

 WITH project_bookings AS MATERIALIZED (
  SELECT a.employee_id,a.staffing_need_id,a.planned_hours,a.start_date,a.end_date
  FROM public.project_staffing_assignments a
  WHERE a.organization_id=p_organization_id AND a.project_id=p_project_id
   AND (NOT founder_demo OR a.employee_id='0196edd0-6c0e-47e2-9cb9-8ff494f9b806'::uuid)
   AND a.assignment_status IN ('planned','confirmed','active')
   AND a.start_date<=p_to AND a.end_date>=p_from
  LIMIT 1001
 ), population AS MATERIALIZED (
  SELECT DISTINCT e.id,e.site_id,coalesce(site.country_code,e.country_code) AS country_code,e.arrival_date,e.departure_date,
    e.is_active AND e.employment_status NOT IN ('inactive','departed','terminated','archived','sorti','inactif') AS eligible
  FROM project_bookings a JOIN public.hr_employees e ON e.organization_id=p_organization_id AND e.id=a.employee_id
  LEFT JOIN public.hr_sites site ON site.id=e.site_id AND site.organization_id=e.organization_id
 ), days AS (
  SELECT e.*,p_from + seq AS day,
   (ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'])[1+extract(dow FROM p_from+seq)::int] AS weekday
  FROM population e CROSS JOIN generate_series(0,p_to-p_from) seq
 ), nominal AS (
  SELECT d.*,
   CASE WHEN d.day<d.arrival_date OR d.day>d.departure_date THEN 0
        WHEN d.eligible IS NOT TRUE OR cal.ties IS DISTINCT FROM 1 OR x.count>1 THEN NULL
        WHEN split.hours IS NULL THEN NULL
        WHEN x.count=0 THEN split.hours
        WHEN x.nonworking THEN 0
        WHEN coalesce(x.hours,split.hours) BETWEEN 0 AND 24 THEN coalesce(x.hours,split.hours) END AS gross,
   split.hours AS standard_hours, split.morning,split.afternoon
  FROM days d
  LEFT JOIN LATERAL (
   SELECT c.work_schedule_id, c.weekly_pattern,c.weekly_work_pattern,c.preference_count
   FROM (
    SELECT source.*,count(*) OVER(PARTITION BY source.is_primary IS TRUE) AS preference_count
    FROM public.hr_employee_contracts source
    WHERE source.organization_id=p_organization_id AND source.employee_id=d.id
      AND source.status IN ('active','signed','current','confirmed')
      AND source.start_date<=d.day AND (source.end_date IS NULL OR source.end_date>=d.day)
   ) c
   ORDER BY c.is_primary IS TRUE DESC LIMIT 1
  ) chosen ON true
  LEFT JOIN LATERAL (
   SELECT x.id,x.ties FROM (
    SELECT c.id,count(*) OVER(PARTITION BY priority,c.is_default,c.created_at) AS ties,
      priority,c.is_default,c.created_at
    FROM public.hr_holiday_calendars c
    CROSS JOIN LATERAL (SELECT CASE WHEN c.site_id=d.site_id THEN 1
     WHEN c.site_id IS NULL AND upper(c.country_code)=upper(d.country_code) THEN 2
     WHEN c.is_default THEN 3 ELSE 4 END AS priority) p
    WHERE c.organization_id=p_organization_id AND c.is_active AND p.priority<4
   ) x ORDER BY x.priority,x.is_default DESC,x.created_at ASC NULLS LAST LIMIT 1
  ) cal ON true
  LEFT JOIN LATERAL (
   SELECT count(*) AS count,bool_or(NOT h.is_working_day) AS nonworking,max(h.hours_override) AS hours
   FROM public.hr_holidays h WHERE h.organization_id=p_organization_id AND h.calendar_id=cal.id AND h.holiday_date=d.day
  ) x ON true
  LEFT JOIN public.hr_work_schedules schedule ON schedule.organization_id=p_organization_id AND schedule.id=chosen.work_schedule_id
  CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(chosen.weekly_work_pattern->'days')='object' THEN chosen.weekly_work_pattern->'days'
    WHEN jsonb_typeof(chosen.weekly_pattern->'days')='object' THEN chosen.weekly_pattern->'days' END AS pattern) pat
  CROSS JOIN LATERAL (
   SELECT CASE WHEN pat.pattern->d.weekday->>'morningHours' ~ '^[0-9]{1,2}([.][0-9]{1,6})?$'
     THEN (pat.pattern->d.weekday->>'morningHours')::numeric END AS morning,
    CASE WHEN pat.pattern->d.weekday->>'afternoonHours' ~ '^[0-9]{1,2}([.][0-9]{1,6})?$'
     THEN (pat.pattern->d.weekday->>'afternoonHours')::numeric END AS afternoon
  ) halves
  CROSS JOIN LATERAL (SELECT (to_jsonb(schedule)->>(d.weekday||'_hours'))::numeric AS hours) daily
  CROSS JOIN LATERAL (
   SELECT CASE WHEN chosen.preference_count<>1 OR chosen.preference_count IS NULL THEN NULL
     WHEN pat.pattern IS NULL AND daily.hours BETWEEN 0 AND 24 THEN daily.hours
     WHEN pat.pattern ?& ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
       AND halves.morning+halves.afternoon BETWEEN 0 AND 24 THEN halves.morning+halves.afternoon END AS hours,
    halves.morning,halves.afternoon
  ) split
 ), net_days AS (
  SELECT n.gross,
   CASE WHEN n.gross IS NULL OR n.gross NOT BETWEEN 0 AND 24 OR a.unknown THEN NULL
        WHEN n.gross=0 THEN 0
        WHEN a.am AND a.pm THEN n.gross
        WHEN a.am OR a.pm THEN CASE WHEN n.gross=n.standard_hours THEN CASE WHEN a.am THEN n.morning ELSE n.afternoon END END
        ELSE 0 END AS absence
  FROM nominal n CROSS JOIN LATERAL (
   SELECT coalesce(bool_or(n.day<>r.start_date OR r.start_period NOT IN ('afternoon','pm')),false) AS am,
     coalesce(bool_or(n.day<>r.end_date OR r.end_period NOT IN ('morning','am')),false) AS pm,
     coalesce(bool_or(t.reduces_capacity IS NULL OR (r.status='manager_approved' AND t.hr_review_is_blocking IS NULL)),false) AS unknown
   FROM public.hr_absence_requests r
   JOIN public.hr_absence_types t ON t.id=r.absence_type_id AND t.organization_id=r.organization_id
   WHERE r.organization_id=p_organization_id AND r.employee_id=n.id AND n.day BETWEEN r.start_date AND r.end_date
     AND t.reduces_capacity IS DISTINCT FROM false
     AND (r.status IN ('approved','validated','hr_approved') OR (r.status='manager_approved' AND t.hr_review_is_blocking IS DISTINCT FROM true))
  ) a
 ), availability AS (
  SELECT CASE WHEN count(*)=count(gross) THEN sum(gross) END AS gross,
         CASE WHEN count(*)=count(absence) THEN sum(absence) END AS absence
  FROM net_days
 ), total_booked AS (
  SELECT CASE WHEN count(*) FILTER (WHERE a.planned_hours IS NULL OR a.planned_hours<0
    OR (a.planned_hours>0 AND (a.start_date<p_from OR a.end_date>p_to)))=0 THEN coalesce(sum(a.planned_hours),0) END AS hours
  FROM public.project_staffing_assignments a JOIN population e ON e.id=a.employee_id
  WHERE a.organization_id=p_organization_id AND a.assignment_status IN ('planned','confirmed','active')
   AND a.start_date<=p_to AND a.end_date>=p_from
 ), undercoverage AS (
  SELECT CASE WHEN count(*) FILTER (WHERE n.requested_hours IS NULL OR n.requested_hours<0 OR n.start_date<p_from OR n.end_date>p_to OR linked.partial)>0
   THEN NULL ELSE coalesce(sum(greatest(n.requested_hours-linked.hours,0)),0) END AS hours
  FROM public.project_staffing_needs n
  CROSS JOIN LATERAL (SELECT coalesce(sum(a.planned_hours),0) AS hours,
    coalesce(bool_or(a.planned_hours IS NULL OR a.planned_hours<0 OR a.start_date<p_from OR a.end_date>p_to),false) AS partial
    FROM project_bookings a WHERE a.staffing_need_id=n.id) linked
  WHERE n.organization_id=p_organization_id AND n.project_id=p_project_id
   AND n.staffing_status IN ('draft','open','requested','approved','partially_staffed','staffed','in_progress','planned','active')
   AND n.start_date<=p_to AND n.end_date>=p_from
 )
 SELECT jsonb_build_object(
  'periodStart',p_from,'periodEnd',p_to,
  'contractualHours',v.gross,'absenceHours',v.absence,'netHours',v.gross-v.absence,
  'assignedHours',b.hours,'availableHours',v.gross-v.absence-b.hours,'undercoverageHours',u.hours,
  'status',CASE WHEN (SELECT count(*) FROM project_bookings)>1000 THEN 'unavailable'
     WHEN NOT EXISTS(SELECT FROM population) THEN 'empty'
     WHEN v.gross IS NULL OR v.absence IS NULL OR b.hours IS NULL OR u.hours IS NULL THEN 'partial' ELSE 'complete' END
 ) INTO result FROM availability v,total_booked b,undercoverage u;

 IF result->>'status'='unavailable' THEN
  RAISE EXCEPTION 'RESOURCE_PROJECTION_INCOMPLETE' USING ERRCODE='54000';
 END IF;
 RETURN result;
END $function$;
COMMIT;
