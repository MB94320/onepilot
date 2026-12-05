-- Exact operator definitions served by DEMO before the expense delegation candidate.
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.tenant_submodule_contracts()
 RETURNS TABLE(scope_key text, module_key text, permission_key text, founder_authority_scope text, lifetime interval, recipient_roles text[])
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT c.scope_key,c.module_key,c.permission_key,c.founder_authority_scope,c.lifetime,c.recipient_roles
 FROM (VALUES
   ('pilotage.access_sharing','pilotage','READ','accès & partage',interval '2 hours',ARRAY['external','manager','member','user']),
   ('finance.overview','finance','READ','finance.overview',interval '2 hours',ARRAY['finance_director'])
 ) c(scope_key,module_key,permission_key,founder_authority_scope,lifetime,recipient_roles)
 JOIN public.canonical_scope_registry s USING (scope_key)
 JOIN public.canonical_module_registry m USING (module_key)
 JOIN public.canonical_permission_registry p USING (permission_key)
 WHERE s.resource_bound AND m.active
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
 v_business_contract record;
 v_business_scope boolean;
 v_business_end timestamptz;
 v_suspension jsonb;
 v_independent_staffing boolean:=false;
BEGIN
 IF p_tenant IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('create','extend','shorten','suspend','reactivate','revoke')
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
   OR (p_action IN ('suspend','reactivate','revoke') AND p_ends_at IS NOT NULL)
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
 SELECT * INTO v_business_contract FROM p6one_admin_access_delegation.business_object_contracts() c
  WHERE c.scope_key=v_scope AND c.module_key=v_module AND c.permission_key=v_permission;
 v_business_scope:=FOUND;
 v_authority_scope := CASE WHEN v_tenant_scope OR v_business_scope THEN v_scope ELSE 'project' END;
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
    OR (v_tenant_scope AND m.role='finance_director' AND v_scope='finance.overview')
    OR (m.role='external' AND ((v_module='projects' AND v_scope='projects.planning')
      OR v_tenant_scope OR (v_project_submodule AND v_scope='resources.staffing')))
    OR (v_business_scope AND (m.role=ANY(v_business_contract.recipient_roles) OR p_action IN ('suspend','revoke')))
   )
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action<>'create' THEN
   v_suspension:=p6one_admin_access_delegation.suspension(p_tenant,v_grant.id,v_grant.ends_at);
 END IF;
 IF (v_suspension IS NOT NULL AND p_action IN ('suspend','extend','shorten'))
   OR (p_action='suspend' AND (v_grant.starts_at>=v_now OR v_grant.ends_at<=v_now))
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 IF p_action='reactivate' THEN
   IF v_suspension IS NULL OR (p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
     AND NOT p6one_admin_access_delegation.invitation_project_submodule(p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id))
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
   -- Managed provenance already binds the original grant and object to this tenant.
   -- Removal stays possible after a project, subscription or membership is suspended.
   UPDATE public.canonical_access_grants SET revoked_at=v_now WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
 ELSE
   IF v_business_scope THEN
     PERFORM FROM p6one_admin_access_delegation.lock_business_object(p_tenant,v_business_contract.object_type,v_scope_id) locked(result)
       WHERE locked.result IS TRUE;
     IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
     IF p_action IN ('extend','shorten','reactivate') AND NOT EXISTS (
       SELECT FROM public.canonical_audit_events a WHERE a.organization_id=p_tenant AND a.target_id=v_grant.id
        AND a.target_type='grant' AND a.action_key='admin.access_delegation.create' AND a.result='success'
        AND a.actor_user_id=v_grant.created_by AND a.metadata->>'recipient_role_at_action'=v_recipient.role
        AND a.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from v_recipient.created_at))
        AND a.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from v_recipient.starts_at))
        AND a.metadata#>>'{after,organization_id}'=p_tenant::text
        AND a.metadata#>>'{after,scope_id}'=v_scope_id::text AND a.metadata#>>'{after,user_id}'=v_user::text
     ) THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
     v_business_end:=p6one_admin_access_delegation.business_object_offer_cap(p_tenant,v_user,v_scope,v_scope_id,v_grant.id);
     IF p_ends_at IS NULL OR v_business_end IS NULL OR p_ends_at>v_business_end
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF (v_project_submodule AND (
         (v_project_contract.organization_id IS NOT NULL AND p_tenant<>v_project_contract.organization_id)
         OR (v_project_contract.project_id IS NOT NULL AND v_scope_id<>v_project_contract.project_id)
         OR p_ends_at IS NULL OR p_ends_at>v_now+v_project_contract.lifetime
         OR (p6one_admin_invite_claim.module_excluded(p_tenant,v_user,v_module)
           AND NOT p6one_admin_access_delegation.invitation_project_submodule(p_tenant,v_user,v_module,v_permission,v_scope,v_scope_id))
         OR p6one_admin_access_delegation.project_submodule_veto(p_tenant,v_scope_id,v_scope,v_user)
         OR (v_scope='resources.absences' AND NOT p6one_project_capacity_private.project_absence_is_published(p_tenant,v_scope_id))
         OR (p_action IN ('extend','shorten','reactivate') AND NOT
           p6one_admin_access_delegation.project_submodule_membership(p_tenant,v_grant.id,v_user,v_module,v_scope,v_scope_id))))
     OR (p_action IN ('extend','shorten','reactivate') AND v_scope='projects.governance'
         AND NOT p6one_admin_access_delegation.governance_membership(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten','reactivate') AND v_tenant_scope
         AND NOT p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,v_grant.id,v_user,v_scope))
     OR (p_action IN ('extend','shorten','reactivate') AND NOT v_tenant_scope AND NOT v_business_scope
         AND NOT v_project_submodule AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))
     OR (p_action IN ('extend','shorten','reactivate') AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership(p_tenant,v_grant.id,v_user))
     OR p6one_admin_access_delegation.supported(v_module,v_permission,v_scope) IS NOT TRUE
     OR (NOT v_tenant_scope AND NOT v_business_scope AND p6one_admin_access_delegation.business_object_exists(
          p_tenant,
          CASE WHEN v_permission<>'APPROVE' AND NOT EXISTS (
            SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.require_live_project
          ) THEN 'project' ELSE 'active_project' END,
          v_scope_id) IS NOT TRUE)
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
     OR (NOT v_tenant_scope AND NOT v_project_submodule AND NOT v_business_scope AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission))
     OR NOT EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||v_module AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF v_scope='resources.staffing' AND v_module='resources' AND v_permission='READ' AND v_recipient.role='external' THEN
     v_independent_staffing:=CASE WHEN p_action='create' THEN
       p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id) IS NULL
     ELSE p6one_admin_access_delegation.staffing_independent_marker(p_tenant,v_grant.id) END;
     IF v_independent_staffing AND p_action<>'create'
       AND (v_grant.created_by<>v_actor OR NOT p6one_admin_access_delegation.staffing_independent_source(p_tenant,v_grant.id,v_user,v_scope_id))
     THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
   END IF;
   IF EXISTS (SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.requires_project_read) THEN
     v_required_read_end:=CASE WHEN v_independent_staffing
       THEN p6one_admin_access_delegation.staffing_independent_cap(p_tenant,v_user,v_scope_id)
       WHEN v_scope='resources.staffing' THEN p6one_admin_access_delegation.staffing_project_read_expiry(p_tenant,v_user,v_scope_id)
       ELSE p6one_admin_access_delegation.project_read_expiry(p_tenant,v_user,v_scope_id) END;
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
     'recipient_membership_started_epoch',extract(epoch from v_recipient.starts_at))
   || CASE WHEN v_independent_staffing AND p_action='create' THEN jsonb_build_object(
     'independent_external_staffing',true,'staffing_issuer_role',v_actor_member.role,
     'staffing_issuer_created_epoch',extract(epoch from v_actor_member.created_at),
     'staffing_issuer_started_epoch',extract(epoch from v_actor_member.starts_at),
     'staffing_issuer_platform',public.is_platform_superadmin()) ELSE '{}'::jsonb END);
 RETURN v_after||jsonb_build_object('suspension',CASE WHEN p_action='suspend'
   THEN jsonb_build_object('suspended_at',v_now,'original_ends_at',v_before->'ends_at') END);
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.exact_authority(p_tenant uuid, p_module text, p_permission text, p_scope text, p_object uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=statement_timestamp();
 v_tenant_scope boolean;
 v_legacy_scope text;
 v_project_contract boolean;
 v_requires_project_read boolean;
 v_business_contract record;
 v_business_scope boolean;
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR p_object IS NULL OR p_scope IS NULL OR p_scope='tenant'
    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document'))
    OR p6one_admin_access_delegation.supported(p_module,p_permission,p_scope) IS NOT TRUE
    OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
 THEN RETURN NULL; END IF;
 SELECT true,c.founder_authority_scope INTO v_tenant_scope,v_legacy_scope
 FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
 WHERE c.scope_key=p_scope AND c.module_key=p_module AND c.permission_key=p_permission;
 v_tenant_scope:=coalesce(v_tenant_scope,false);
 SELECT * INTO v_business_contract FROM p6one_admin_access_delegation.business_object_contracts() c
 WHERE c.scope_key=p_scope AND c.module_key=p_module AND c.permission_key=p_permission;
 v_business_scope:=FOUND;
 IF v_tenant_scope THEN
   IF p_object IS DISTINCT FROM p_tenant THEN RETURN NULL; END IF;
 ELSIF v_business_scope THEN
   IF p6one_admin_access_delegation.business_object_exists(p_tenant,v_business_contract.object_type,p_object) IS NOT TRUE
   THEN RETURN NULL; END IF;
 ELSE
   SELECT c.requires_project_read INTO v_requires_project_read
   FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=p_scope;
   IF NOT FOUND OR p6one_admin_access_delegation.business_object_exists(p_tenant,'active_project',p_object) IS NOT TRUE
   THEN RETURN NULL; END IF;
   v_project_contract:=EXISTS(SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
    WHERE c.scope_key=p_scope);
   IF v_project_contract AND NOT EXISTS(SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
     WHERE c.scope_key=p_scope AND c.module_key=p_module AND c.permission_key=p_permission
       AND (c.organization_id IS NULL OR c.organization_id=p_tenant)
       AND (c.project_id IS NULL OR c.project_id=p_object))
   THEN RETURN NULL; END IF;
   -- The specialist routes still enforce their prerequisites. This also keeps
   -- a catalogue exception from granting access to the primary project.
   IF v_requires_project_read AND public.p6one_authorize(p_tenant,'projects','READ','project',p_object) IS NOT TRUE
     AND (p_scope<>'resources.staffing' OR p6one_admin_access_delegation.project_submodule_read(p_tenant,p_object,p_scope) IS NOT TRUE)
   THEN RETURN NULL; END IF;
 END IF;

 IF NOT EXISTS (
   SELECT FROM public.canonical_access_grants g
   JOIN public.organization_members m ON m.organization_id=g.organization_id AND m.user_id=g.user_id
   JOIN public.canonical_audit_events e ON e.organization_id=g.organization_id AND e.target_id=g.id
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.created_by<>v_actor
     AND g.module_key=p_module AND g.permission_key=p_permission AND g.scope_key=p_scope AND g.scope_id=p_object
     AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=v_now
     AND (m.ends_at IS NULL OR (m.ends_at>v_now AND g.ends_at IS NOT NULL AND g.ends_at<=m.ends_at))
     AND e.target_type='grant' AND e.action_key='admin.access_delegation.create' AND e.result='success'
     AND e.actor_user_id=g.created_by AND e.metadata->>'authority_source' IN ('platform_superadmin','tenant_owner','tenant_admin')
     AND e.metadata->>'recipient_role_at_action'=m.role
     AND e.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from m.created_at))
     AND e.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from m.starts_at))
     AND e.metadata#>>'{after,id}'=g.id::text AND e.metadata#>>'{after,organization_id}'=p_tenant::text
     AND e.metadata#>>'{after,user_id}'=v_actor::text AND e.metadata#>>'{after,module_key}'=p_module
     AND e.metadata#>>'{after,permission_key}'=p_permission AND e.metadata#>>'{after,scope_key}'=p_scope
     AND e.metadata#>>'{after,scope_id}'=p_object::text
     AND (NOT v_tenant_scope OR p6one_admin_access_delegation.tenant_submodule_membership(p_tenant,g.id,v_actor,p_scope))
     AND (NOT v_business_scope OR (m.role=ANY(v_business_contract.recipient_roles) AND g.ends_at IS NOT NULL))
     AND (NOT coalesce(v_project_contract,false) OR
       p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,v_actor,p_module,p_scope,p_object))
     AND CASE WHEN p_scope='projects.governance' AND p_permission IN ('WRITE','APPROVE')
          THEN p6one_admin_access_delegation.governance_membership(p_tenant,g.id,v_actor)
        WHEN p_permission='APPROVE' AND p_module='projects' AND p_scope='project'
          THEN p6one_admin_access_delegation.effective_approval(p_tenant,g.id,v_actor,p_object)
        ELSE p_permission='READ' OR (p_module,p_permission,p_scope)=('documents','EXPORT','document') END
 ) THEN RETURN NULL; END IF;

 IF EXISTS (
   SELECT FROM public.canonical_access_grants d
   WHERE d.organization_id=p_tenant AND d.user_id=v_actor AND d.module_key=p_module
     AND d.permission_key IN ('READ',p_permission) AND d.effect='deny' AND d.revoked_at IS NULL
     AND d.starts_at<=v_now AND (d.ends_at IS NULL OR d.ends_at>v_now)
     AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_tenant))
       OR ((d.scope_key=p_scope OR d.scope_key=v_legacy_scope OR (NOT v_tenant_scope AND d.scope_key='project'))
         AND (d.scope_id IS NULL OR d.scope_id=p_object)))
 ) OR (coalesce(v_project_contract,false) AND p6one_admin_access_delegation.project_submodule_veto(p_tenant,p_object,p_scope,v_actor))
 THEN RETURN 'explicit_deny'; END IF;
 -- The register keeps its existing legacy matrix and action matching. A
 -- negative decision from that guard must not become a canonical ALLOW.
 IF v_tenant_scope AND p_module='pilotage' AND p_scope='pilotage.access_sharing'
    AND p6one_pilotage_access_registry.delegated_view(p_tenant) IS NOT TRUE
 THEN RETURN 'consumer_guard'; END IF;
 IF v_business_scope AND p6one_admin_access_delegation.business_object_veto(p_tenant,v_business_contract.object_type,v_actor)
 THEN RETURN 'consumer_guard'; END IF;
 IF v_business_scope AND v_business_contract.object_type='active_work_package'
   AND p6one_admin_access_delegation.lot_parent_deny_start(p_tenant,p_object,v_actor,ARRAY['READ'])<=v_now
 THEN RETURN 'explicit_deny'; END IF;
 IF p_scope='resources.absences'
   AND p6one_admin_access_delegation.project_submodule_read(p_tenant,p_object,p_scope) IS NOT TRUE
 THEN RETURN 'consumer_guard'; END IF;
 RETURN 'exact_delegation';
EXCEPTION WHEN insufficient_privilege THEN RETURN NULL;
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.tenant_submodule_offer(p_tenant uuid, p_recipient uuid, p_scope text, p_scope_id uuid)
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
CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.tenant_submodule_membership(p_tenant uuid, p_grant uuid, p_user uuid, p_scope text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
   UNION ALL SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope
   UNION ALL SELECT FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope
   UNION ALL SELECT FROM p6one_admin_access_delegation.business_object_contracts() c
   WHERE c.module_key=p_module AND c.permission_key=p_permission AND c.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry WHERE permission_key=p_permission)
   AND EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key=p_scope AND resource_bound)
   AND EXISTS(SELECT FROM public.canonical_module_registry WHERE module_key=p_module AND active)
$function$;
