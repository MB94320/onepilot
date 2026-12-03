-- ADM-08/09/10 candidate: exact project READ delegation for planning tasks and dependencies.
-- No effect on project master data, generic project READ, or any writing policy.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_admin_access_delegation.planning_read(uuid,uuid)') IS NOT NULL
   OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR NOT EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='project' AND resource_bound)
   OR EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='projects.planning')
   OR EXISTS (
     SELECT FROM (VALUES
       ('p6one_admin_access_delegation.supported(text,text,text)','3860cf1e03020b2d1031893eda8378ad'),
       ('p6one_admin_access_delegation.options(uuid)','b7d2a99efbdef6cfafcab0440781a9cb'),
       ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','d90521d5ab2d4e210d86d8c1ed623f11')
     ) expected(signature,body_hash)
     LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
     WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
   )
   OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
   OR (SELECT count(*) FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
       WHERE c.oid IN ('public.project_tasks'::regclass,'public.project_dependencies'::regclass)
         AND c.relrowsecurity AND p.polname IN ('planning_read','planning_read_limit')
         AND p.polcmd='r' AND p.polpermissive=(p.polname='planning_read')
         AND p.polroles=ARRAY['authenticated'::regrole::oid] AND p.polwithcheck IS NULL
         AND regexp_replace(pg_get_expr(p.polqual,p.polrelid),'(public\.|::text|\s)','','g')
           ='p6one_authorize(organization_id,''projects'',''READ'',''project'',project_id)')<>4
   OR EXISTS (
     SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) AS api(role_name)
     WHERE has_table_privilege(api.role_name,'public.canonical_access_grants','TRUNCATE')
        OR has_table_privilege(api.role_name,'public.canonical_audit_events','TRUNCATE')
   )
   OR EXISTS (
     SELECT FROM pg_policy WHERE polrelid IN ('public.canonical_access_grants'::regclass,'public.canonical_audit_events'::regclass)
       AND polpermissive AND polcmd IN ('*','a','w','d')
   )
 THEN RAISE EXCEPTION 'ADMIN_PLANNING_DELEGATION_PREREQUISITES'; END IF;
END
$preflight$;

INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
 VALUES ('projects.planning','Planification du projet',true);

-- Distinct narrow READ gate for the planning consumer. The general resolver
-- receives no project-level grant, and legacy planning writes remain unchanged.
CREATE FUNCTION p6one_admin_access_delegation.planning_read(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR p_project IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR public.current_organization_role(p_tenant) NOT IN ('manager','member')
    OR public.current_organization_role(p_tenant) IS NULL
    OR public.p6one_authorize(p_tenant,'projects','READ','tenant',NULL) IS NOT TRUE
    OR NOT EXISTS (
      SELECT FROM public.project_projects p
      WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL
    ) THEN RETURN false; END IF;
 IF NOT EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='projects' AND g.permission_key='READ'
     AND g.scope_key='projects.planning' AND g.scope_id=p_project AND g.effect='allow'
     AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND p6one_admin_access_delegation.provenance(p_tenant,g.id)
 ) OR EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='projects' AND g.permission_key='READ'
     AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
       OR (g.scope_key IN ('project','projects.planning') AND (g.scope_id IS NULL OR g.scope_id=p_project)))
 ) THEN RETURN false; END IF;
 RETURN p6one_session_read.require_active(true) IS NOT NULL;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$read$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.planning_read(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_access_delegation.planning_read(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.supported(p_module text,p_permission text,p_scope text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $supported$
 SELECT p_permission='READ' AND ((p_scope='project' AND p_module IN ('projects','finance'))
     OR (p_scope='projects.planning' AND p_module='projects'))
   AND EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key=p_scope AND resource_bound)
   AND EXISTS(SELECT FROM public.canonical_module_registry WHERE module_key=p_module AND active)
$supported$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.options(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $options$
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 RETURN jsonb_build_object('organization_id',p_tenant,'options',coalesce((
   SELECT jsonb_agg(jsonb_build_object('module_key',m.module_key,'permission_key','READ','scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key)
   FROM public.canonical_module_registry m
   CROSS JOIN (VALUES ('project'),('projects.planning')) catalog(scope_key)
   WHERE p6one_admin_access_delegation.supported(m.module_key,'READ',catalog.scope_key)
     AND public.p6one_authorize(p_tenant,m.module_key,'READ','tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE
     AND EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||m.module_key AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
 ),'[]'::jsonb));
END
$options$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.operate(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_module text,p_permission text,
 p_scope text,p_scope_id uuid,p_starts_at timestamptz,p_ends_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $command$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_owner uuid;
 v_actor_member public.organization_members%ROWTYPE;
 v_recipient public.organization_members%ROWTYPE;
 v_user uuid;
 v_module text;
 v_scope text;
 v_scope_id uuid;
 v_starts_at timestamptz;
 v_before jsonb;
 v_grant public.canonical_access_grants%ROWTYPE;
 v_after jsonb;
BEGIN
 IF p_tenant IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('create','extend','revoke')
   OR char_length(btrim(p_reason)) NOT BETWEEN 8 AND 2000 OR p_reason IS NULL
   OR (p_starts_at IS NOT NULL AND NOT isfinite(p_starts_at))
   OR (p_ends_at IS NOT NULL AND NOT isfinite(p_ends_at))
   OR (p_action='create' AND (p_scope_id IS NULL
        OR p6one_admin_access_delegation.supported(p_module,p_permission,p_scope) IS NOT TRUE
        OR (p_starts_at IS NOT NULL AND p_starts_at<v_now)
        OR (p_ends_at IS NOT NULL AND p_ends_at<=coalesce(p_starts_at,v_now))))
   OR (p_action<>'create' AND (p_module IS NOT NULL OR p_permission IS NOT NULL OR p_scope IS NOT NULL
        OR p_scope_id IS NOT NULL OR p_starts_at IS NOT NULL))
   OR (p_action='extend' AND (p_ends_at IS NULL OR p_ends_at<=v_now))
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
   v_scope := p_scope;
   v_scope_id := p_scope_id;
   v_starts_at := coalesce(p_starts_at,v_now);
 ELSE
   SELECT * INTO v_grant FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.id=p_target AND g.revoked_at IS NULL
     AND g.effect='allow' AND g.permission_key='READ' AND (g.scope_key='project' AND g.module_key IN ('projects','finance')
       OR g.scope_key='projects.planning' AND g.module_key='projects') AND g.scope_id IS NOT NULL
     AND p6one_admin_access_delegation.provenance(p_tenant,g.id)
   FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
   v_user := v_grant.user_id;
   v_module := v_grant.module_key;
   v_scope := v_grant.scope_key;
   v_scope_id := v_grant.scope_id;
   v_starts_at := v_grant.starts_at;
   v_before := jsonb_build_object('starts_at',v_grant.starts_at,'ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at);
 END IF;

 IF v_user=v_actor OR v_user=v_owner OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=v_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_recipient FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_user AND m.role IN ('manager','member','user')
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='revoke' THEN
   -- Managed provenance already binds the original grant and object to this tenant.
   -- Removal stays possible after a project, subscription or membership is suspended.
   UPDATE public.canonical_access_grants SET revoked_at=v_now WHERE id=v_grant.id RETURNING * INTO STRICT v_grant;
 ELSE
   IF p6one_admin_access_delegation.supported(v_module,'READ',v_scope) IS NOT TRUE
     OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id)
     OR v_recipient.status IS DISTINCT FROM 'active' OR v_recipient.suspended_at IS NOT NULL OR v_recipient.revoked_at IS NOT NULL
     OR v_recipient.starts_at IS NULL OR v_recipient.starts_at>v_now
     OR (v_recipient.ends_at IS NOT NULL AND (p_ends_at IS NULL OR p_ends_at>v_recipient.ends_at))
     OR (v_actor_member.ends_at IS NOT NULL AND (p_ends_at IS NULL OR p_ends_at>v_actor_member.ends_at))
   THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
   IF public.p6one_authorize(p_tenant,v_module,'READ','tenant',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'SHARE','tenant',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'READ','project',v_scope_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,'SHARE','project',v_scope_id) IS NOT TRUE
     OR NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key='READ')
     OR NOT EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||v_module AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   -- An ordinary admin must hold independent READ and SHARE support for the whole window.
   -- This prevents a delegation chain and extension beyond a time-limited source.
   IF public.is_platform_superadmin() IS NOT TRUE AND EXISTS (
     SELECT FROM (VALUES ('READ'),('SHARE')) required(permission_key)
     WHERE NOT EXISTS (
       SELECT FROM public.canonical_access_grants g
       WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=v_module
         AND g.permission_key=required.permission_key AND g.scope_key='project'
         AND (g.scope_id IS NULL OR g.scope_id=v_scope_id) AND g.effect='allow'
         AND g.revoked_at IS NULL AND g.starts_at<=v_now
         AND (g.ends_at IS NULL OR (p_ends_at IS NOT NULL AND g.ends_at>=p_ends_at))
         AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
     )
   ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF p_action='extend' AND (v_grant.ends_at IS NULL OR v_grant.ends_at<=v_now OR p_ends_at<=v_grant.ends_at)
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   IF EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id IN (v_user,v_actor) AND g.module_key=v_module
       AND (g.permission_key='READ' OR (g.user_id=v_actor AND g.permission_key='SHARE' AND g.effect='deny'))
       AND g.revoked_at IS NULL AND g.id IS DISTINCT FROM v_grant.id
       AND (g.ends_at IS NULL OR g.ends_at>greatest(v_starts_at,v_now))
       AND (p_ends_at IS NULL OR g.starts_at<p_ends_at)
       AND (
         (g.effect='deny' AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
           OR (g.scope_key IN ('project',v_scope) AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))))
         OR (g.effect='allow' AND g.user_id=v_user AND g.scope_key=v_scope AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))
       )
   ) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

   IF p_action='create' THEN
     INSERT INTO public.canonical_access_grants
       (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,created_by,reason)
     VALUES (p_tenant,v_user,v_module,'READ',v_scope,v_scope_id,'allow',v_starts_at,p_ends_at,v_actor,btrim(p_reason))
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
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'before',v_before,'after',v_after));
 RETURN v_after;
END
$command$;

-- Broaden only the two verified planning row-read consumers. The prior
-- permissive and restrictive policies retain the exact general READ predicate.
ALTER POLICY planning_read ON public.project_tasks
 USING (public.p6one_authorize(organization_id,'projects','READ','project',project_id)
     OR p6one_admin_access_delegation.planning_read(organization_id,project_id));
ALTER POLICY planning_read_limit ON public.project_tasks
 USING (public.p6one_authorize(organization_id,'projects','READ','project',project_id)
     OR p6one_admin_access_delegation.planning_read(organization_id,project_id));
ALTER POLICY planning_read ON public.project_dependencies
 USING (public.p6one_authorize(organization_id,'projects','READ','project',project_id)
     OR p6one_admin_access_delegation.planning_read(organization_id,project_id));
ALTER POLICY planning_read_limit ON public.project_dependencies
 USING (public.p6one_authorize(organization_id,'projects','READ','project',project_id)
     OR p6one_admin_access_delegation.planning_read(organization_id,project_id));

NOTIFY pgrst,'reload schema';
COMMIT;
