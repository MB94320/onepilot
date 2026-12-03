-- V5.5 successor for ADM-07. The earlier candidate is not a dependency.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_project_roles') IS NOT NULL
   OR to_regprocedure('public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_project_role_assignments(uuid,uuid)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_project_role_assignment_catalog(uuid)') IS NOT NULL
   OR to_regprocedure('p6one_admin_access_delegation.require_admin(uuid)') IS NULL
   OR to_regprocedure('p6one_admin_access_delegation.options(uuid)') IS NULL
   OR to_regprocedure('p6one_admin_access_delegation.provenance(uuid,uuid)') IS NULL
   OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=
       to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)')) IS DISTINCT FROM '38f108efbd986149eabcd3a2166634bc'
   OR (SELECT count(*) FROM public.canonical_role_registry WHERE role_key IN ('member','manager') AND NOT platform_role)<>2
   OR NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.organization_members'::regclass
       AND attname='created_at' AND atttypid='timestamptz'::regtype AND attnotnull AND NOT attisdropped)
   OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
   OR EXISTS (SELECT FROM pg_class WHERE oid IN ('public.canonical_access_grants'::regclass,
        'public.canonical_audit_events'::regclass) AND NOT relrowsecurity)
   OR EXISTS (SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) AS api(role_name)
     WHERE has_table_privilege(api.role_name,'public.canonical_access_grants','TRUNCATE')
        OR has_table_privilege(api.role_name,'public.canonical_audit_events','TRUNCATE'))
   OR EXISTS (SELECT FROM pg_policy WHERE polrelid IN ('public.canonical_access_grants'::regclass,
       'public.canonical_audit_events'::regclass) AND polpermissive AND polcmd IN ('*','a','w','d'))
 THEN RAISE EXCEPTION 'ADMIN_ADDITIONAL_PROJECT_ROLES_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_project_roles;
REVOKE ALL ON SCHEMA p6one_admin_project_roles FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_project_roles TO authenticated;

CREATE TABLE p6one_admin_project_roles.assignments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 project_id uuid NOT NULL,
 role_key text NOT NULL REFERENCES public.canonical_role_registry(role_key),
 recipient_role_key text NOT NULL REFERENCES public.canonical_role_registry(role_key),
 membership_created_at timestamptz NOT NULL,
 membership_starts_at timestamptz NOT NULL,
 starts_at timestamptz NOT NULL,
 ends_at timestamptz,
 suspended_at timestamptz,
 revoked_at timestamptz,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK ((recipient_role_key='external' AND role_key IN ('member','manager'))
   OR (recipient_role_key='member' AND role_key='manager')),
 CHECK (ends_at IS NULL OR ends_at>starts_at)
);
ALTER TABLE p6one_admin_project_roles.assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_project_roles.assignments FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX admin_project_role_assignment_lookup_idx
 ON p6one_admin_project_roles.assignments(organization_id,user_id,project_id,starts_at)
 WHERE revoked_at IS NULL;
CREATE INDEX admin_project_role_assignment_list_idx
 ON p6one_admin_project_roles.assignments(organization_id,user_id,created_at DESC,id);

-- Names and permission defaults come from the canonical role catalogue.
-- Only verified project READ consumers are offered by this tranche.
CREATE FUNCTION p6one_admin_project_roles.permissions(p_role text)
RETURNS TABLE(module_key text,permission_key text,scope_key text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $catalog$
 SELECT permissions.module_key,'READ'::text,'project'::text
 FROM public.canonical_role_permissions permissions
 JOIN public.canonical_module_registry modules USING (module_key)
 JOIN public.canonical_role_registry roles USING (role_key)
 WHERE permissions.role_key=p_role AND p_role IN ('member','manager') AND NOT roles.platform_role
   AND modules.active AND permissions.permission_key='READ' AND permissions.module_key IN ('projects','finance')
$catalog$;

CREATE FUNCTION p6one_admin_project_roles.effective(
 p_tenant uuid,p_module text,p_permission text,p_scope text,p_scope_id uuid
)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $effective$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
BEGIN
 IF p_permission IS DISTINCT FROM 'READ' OR p_scope IS DISTINCT FROM 'project' OR p_scope_id IS NULL
    OR v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RETURN false; END IF;
 IF NOT EXISTS (
   SELECT FROM p6one_admin_project_roles.assignments a
   JOIN public.organization_members m ON m.organization_id=a.organization_id AND m.user_id=a.user_id
   JOIN public.organizations o ON o.id=a.organization_id
   JOIN public.project_projects p ON p.organization_id=a.organization_id AND p.id=a.project_id
   CROSS JOIN LATERAL p6one_admin_project_roles.permissions(a.role_key) allowed
   WHERE a.organization_id=p_tenant AND a.user_id=v_actor AND a.project_id=p_scope_id
     AND a.starts_at<=v_now AND (a.ends_at IS NULL OR a.ends_at>v_now)
     AND a.revoked_at IS NULL AND a.suspended_at IS NULL
     AND CASE m.role WHEN 'user' THEN 'member' ELSE m.role END=a.recipient_role_key
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.created_at=a.membership_created_at AND m.starts_at=a.membership_starts_at
     AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
     AND o.owner_user_id IS DISTINCT FROM v_actor AND allowed.module_key=p_module
     AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=v_actor)
 ) THEN RETURN false; END IF;

 -- The canonical resolver checks project denies; an additional profile also honors
 -- tenant READ denies and never erases a role restriction on another action.
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=p_module
     AND g.permission_key='READ' AND g.effect='deny' AND g.scope_key='tenant'
     AND (g.scope_id IS NULL OR g.scope_id=p_tenant)
     AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
 ) THEN RETURN false; END IF;
 RETURN p6one_session_read.require_active(true) IS NOT NULL;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$effective$;

CREATE FUNCTION p6one_admin_project_roles.project_row(p_assignment p6one_admin_project_roles.assignments)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $row$
 SELECT jsonb_build_object('id',p_assignment.id,'organization_id',p_assignment.organization_id,
   'user_id',p_assignment.user_id,'project_id',p_assignment.project_id,'role_key',p_assignment.role_key,
   'starts_at',p_assignment.starts_at,'ends_at',p_assignment.ends_at,'suspended_at',p_assignment.suspended_at,
   'revoked_at',p_assignment.revoked_at,
   'status',CASE WHEN p_assignment.revoked_at IS NOT NULL THEN 'revoked'
       WHEN p_assignment.ends_at<=statement_timestamp() THEN 'expired'
       WHEN p_assignment.suspended_at IS NOT NULL THEN 'suspended'
       WHEN p_assignment.starts_at>statement_timestamp() THEN 'scheduled' ELSE 'active' END,
   'permissions',coalesce((
     SELECT jsonb_agg(to_jsonb(permission) ORDER BY permission.module_key)
     FROM p6one_admin_project_roles.permissions(p_assignment.role_key) permission
   ),'[]'::jsonb))
$row$;

CREATE FUNCTION p6one_admin_project_roles.catalog(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $catalog$
DECLARE
 v_rows jsonb;
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT coalesce(jsonb_agg(to_jsonb(entries) ORDER BY entries.role_key),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT r.role_key,CASE WHEN r.role_key='member' THEN ARRAY['external'] ELSE ARRAY['member','external'] END AS eligible_primary_roles,
     (SELECT jsonb_agg(to_jsonb(permission) ORDER BY permission.module_key)
       FROM p6one_admin_project_roles.permissions(r.role_key) permission) AS permissions
   FROM public.canonical_role_registry r
   WHERE r.role_key IN ('member','manager') AND NOT r.platform_role
     AND (SELECT count(*) FROM p6one_admin_project_roles.permissions(r.role_key))=2
     AND NOT EXISTS (
       SELECT FROM p6one_admin_project_roles.permissions(r.role_key) permission
       WHERE NOT EXISTS (
         SELECT FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
           options(module_key text,permission_key text,scope_key text)
         WHERE options.module_key=permission.module_key AND options.permission_key=permission.permission_key
           AND options.scope_key=permission.scope_key
       )
     )
 ) entries;
 RETURN jsonb_build_object('organization_id',p_tenant,'profiles',v_rows);
END
$catalog$;

CREATE FUNCTION p6one_admin_project_roles.list(p_tenant uuid,p_recipient uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $list$
DECLARE
 v_rows jsonb;
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_recipient IS NULL OR p_recipient=auth.uid() OR NOT EXISTS (
   SELECT FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
   WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role IN ('member','user','external')
     AND m.user_id IS DISTINCT FROM o.owner_user_id
     AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_recipient)
 ) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(entries.row_data ORDER BY entries.created_at DESC,entries.id),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT a.created_at,a.id,p6one_admin_project_roles.project_row(a) AS row_data
   FROM p6one_admin_project_roles.assignments a
   WHERE a.organization_id=p_tenant AND a.user_id=p_recipient
     AND (public.p6one_authorize(p_tenant,'projects','READ','project',a.project_id) IS TRUE OR a.created_by=auth.uid())
   ORDER BY a.created_at DESC,a.id LIMIT 101
 ) entries;
 IF jsonb_array_length(v_rows)>100 THEN RAISE EXCEPTION 'SOURCE_OF_TRUTH_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'rows',v_rows);
END
$list$;

CREATE FUNCTION p6one_admin_project_roles.require_delegable(
 p_tenant uuid,p_recipient uuid,p_project uuid,p_role text,p_start timestamptz,p_end timestamptz,p_actor_end timestamptz
)
RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $authority$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
BEGIN
 IF NOT EXISTS(SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project)
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF (p_actor_end IS NOT NULL AND (p_end IS NULL OR p_end>p_actor_end))
    OR (SELECT count(*) FROM p6one_admin_project_roles.permissions(p_role))<>2
    OR NOT EXISTS (
      SELECT FROM jsonb_to_recordset(p6one_admin_project_roles.catalog(p_tenant)->'profiles') roles(role_key text)
      WHERE roles.role_key=p_role
    )
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF EXISTS (
   SELECT FROM p6one_admin_project_roles.permissions(p_role) action
   WHERE public.p6one_authorize(p_tenant,action.module_key,'READ','project',p_project) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,action.module_key,'SHARE','project',p_project) IS NOT TRUE
     OR (public.is_platform_superadmin() IS NOT TRUE AND EXISTS (
       SELECT FROM (VALUES ('READ'),('SHARE')) required(permission_key)
       WHERE NOT EXISTS (
         SELECT FROM public.canonical_access_grants g
         WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=action.module_key
           AND g.permission_key=required.permission_key AND g.scope_key='project'
           AND (g.scope_id IS NULL OR g.scope_id=p_project) AND g.effect='allow'
           AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR (p_end IS NOT NULL AND p_end<=g.ends_at))
           AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
       )
     ))
 ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   JOIN p6one_admin_project_roles.permissions(p_role) action ON action.module_key=g.module_key
   WHERE g.organization_id=p_tenant AND g.user_id IN (v_actor,p_recipient)
     AND (g.permission_key='READ' OR (g.user_id=v_actor AND g.permission_key='SHARE'))
     AND g.effect='deny' AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>greatest(p_start,v_now))
     AND (p_end IS NULL OR g.starts_at<p_end)
     AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
       OR (g.scope_key='project' AND (g.scope_id IS NULL OR g.scope_id=p_project)))
 ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
END
$authority$;

CREATE FUNCTION p6one_admin_project_roles.operate(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_project uuid,p_role text,
 p_starts_at timestamptz,p_ends_at timestamptz
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $command$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_start timestamptz := coalesce(p_starts_at,v_now);
 v_end timestamptz := p_ends_at;
 v_role text := p_role;
 v_project uuid := p_project;
 v_owner uuid;
 v_authority text;
 v_actor_end timestamptz;
 v_recipient public.organization_members%ROWTYPE;
 v_recipient_role text;
 v_assignment p6one_admin_project_roles.assignments%ROWTYPE;
 v_user uuid;
 v_before jsonb;
 v_result jsonb;
BEGIN
 IF p_tenant IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('create','extend','suspend','reactivate','revoke')
   OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 8 AND 2000
   OR (p_action='create' AND (p_project IS NULL OR p_role IS NULL OR p_role NOT IN ('member','manager')
     OR (p_starts_at IS NOT NULL AND (NOT isfinite(p_starts_at) OR p_starts_at<v_now))
     OR (p_ends_at IS NOT NULL AND (NOT isfinite(p_ends_at) OR p_ends_at<=v_start))))
   OR (p_action<>'create' AND (p_project IS NOT NULL OR p_role IS NOT NULL OR p_starts_at IS NOT NULL))
   OR (p_action='extend' AND (p_ends_at IS NULL OR NOT isfinite(p_ends_at) OR p_ends_at<=v_now))
   OR (p_action NOT IN ('create','extend') AND p_ends_at IS NOT NULL)
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT owner_user_id INTO v_owner FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active'
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='create' THEN
   v_user := p_target;
 ELSE
   SELECT * INTO v_assignment FROM p6one_admin_project_roles.assignments
   WHERE organization_id=p_tenant AND id=p_target AND revoked_at IS NULL
     AND (created_by=v_actor OR public.p6one_authorize(p_tenant,'projects','READ','project',project_id) IS TRUE)
   FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
   v_user := v_assignment.user_id;
   v_project := v_assignment.project_id;
   v_role := v_assignment.role_key;
   v_start := v_assignment.starts_at;
   v_end := CASE WHEN p_action='extend' THEN p_ends_at ELSE v_assignment.ends_at END;
   v_before := p6one_admin_project_roles.project_row(v_assignment);
 END IF;
 IF v_user=v_actor OR v_user=v_owner OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=v_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_recipient FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_user AND m.role IN ('member','user','external')
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_recipient_role := CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END;

 IF p_action IN ('create','extend','reactivate') THEN
   IF NOT ((v_recipient_role='external' AND v_role IN ('member','manager'))
        OR (v_recipient_role='member' AND v_role='manager'))
      OR v_recipient.status IS DISTINCT FROM 'active' OR v_recipient.revoked_at IS NOT NULL OR v_recipient.suspended_at IS NOT NULL
      OR v_recipient.starts_at IS NULL OR v_recipient.starts_at>v_now
      OR (v_recipient.ends_at IS NOT NULL AND (v_end IS NULL OR v_end>v_recipient.ends_at))
      OR (p_action<>'create' AND (
          v_assignment.recipient_role_key IS DISTINCT FROM v_recipient_role
          OR v_assignment.membership_created_at IS DISTINCT FROM v_recipient.created_at
          OR v_assignment.membership_starts_at IS DISTINCT FROM v_recipient.starts_at
          OR (v_assignment.ends_at IS NOT NULL AND v_assignment.ends_at<=v_now)
      ))
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF (p_action='extend' AND (v_assignment.ends_at IS NULL OR v_end<=v_assignment.ends_at))
     OR (p_action='reactivate' AND v_assignment.suspended_at IS NULL)
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

   PERFORM p6one_admin_project_roles.require_delegable(p_tenant,v_user,v_project,v_role,v_start,v_end,v_actor_end);
   IF EXISTS (
     SELECT FROM p6one_admin_project_roles.assignments a
     WHERE a.organization_id=p_tenant AND a.user_id=v_user AND a.project_id=v_project AND a.role_key=v_role
       AND a.id IS DISTINCT FROM v_assignment.id AND a.revoked_at IS NULL
       AND a.membership_created_at=v_recipient.created_at AND a.membership_starts_at=v_recipient.starts_at
       AND (a.ends_at IS NULL OR a.ends_at>greatest(v_start,v_now)) AND (v_end IS NULL OR a.starts_at<v_end)
   ) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 END IF;

 CASE p_action
 WHEN 'create' THEN
   INSERT INTO p6one_admin_project_roles.assignments
     (organization_id,user_id,project_id,role_key,recipient_role_key,membership_created_at,membership_starts_at,starts_at,ends_at,created_by)
   VALUES (p_tenant,v_user,v_project,v_role,v_recipient_role,v_recipient.created_at,v_recipient.starts_at,v_start,v_end,v_actor)
   RETURNING * INTO STRICT v_assignment;
 WHEN 'extend' THEN
   UPDATE p6one_admin_project_roles.assignments SET ends_at=v_end WHERE id=v_assignment.id RETURNING * INTO STRICT v_assignment;
 WHEN 'suspend' THEN
   IF v_assignment.suspended_at IS NOT NULL OR v_assignment.ends_at<=v_now
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   UPDATE p6one_admin_project_roles.assignments SET suspended_at=v_now WHERE id=v_assignment.id RETURNING * INTO STRICT v_assignment;
 WHEN 'reactivate' THEN
   UPDATE p6one_admin_project_roles.assignments SET suspended_at=NULL WHERE id=v_assignment.id RETURNING * INTO STRICT v_assignment;
 WHEN 'revoke' THEN
   UPDATE p6one_admin_project_roles.assignments SET revoked_at=v_now WHERE id=v_assignment.id RETURNING * INTO STRICT v_assignment;
 END CASE;

 v_result := p6one_admin_project_roles.project_row(v_assignment);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (v_actor,p_tenant,'admin.project_role_assignment.'||p_action,'role_assignment',v_assignment.id,'success',
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'before',v_before,'assignment',v_result));
 RETURN v_result;
END
$command$;

CREATE FUNCTION public.p6_admin_project_role_assignment(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_project uuid DEFAULT NULL,p_role text DEFAULT NULL,
 p_starts_at timestamptz DEFAULT NULL,p_ends_at timestamptz DEFAULT NULL
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_admin_project_roles.operate(p_tenant,p_action,p_target,p_reason,p_project,p_role,p_starts_at,p_ends_at)
$route$;

CREATE FUNCTION public.p6_admin_project_role_assignments(p_tenant uuid,p_recipient uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_admin_project_roles.list(p_tenant,p_recipient)
$route$;

CREATE FUNCTION public.p6_admin_project_role_assignment_catalog(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_admin_project_roles.catalog(p_tenant)
$route$;

REVOKE ALL ON FUNCTION p6one_admin_project_roles.permissions(text),
 p6one_admin_project_roles.effective(uuid,text,text,text,uuid),p6one_admin_project_roles.project_row(p6one_admin_project_roles.assignments),
 p6one_admin_project_roles.require_delegable(uuid,uuid,uuid,text,timestamptz,timestamptz,timestamptz),
 p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz),p6one_admin_project_roles.list(uuid,uuid),
 p6one_admin_project_roles.catalog(uuid),public.p6_admin_project_role_assignment_catalog(uuid),
 public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz),public.p6_admin_project_role_assignments(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz),
 p6one_admin_project_roles.list(uuid,uuid),p6one_admin_project_roles.catalog(uuid),public.p6_admin_project_role_assignment_catalog(uuid),
 public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz),
 public.p6_admin_project_role_assignments(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.p6one_authorization_decision(p_organization_id uuid, p_module_key text, p_permission_key text, p_scope_key text DEFAULT 'tenant'::text, p_scope_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
DECLARE
  v_user uuid:=auth.uid(); v_role text; v_plan_version uuid; v_has_grant boolean; v_has_deny boolean; v_has_primary boolean; v_has_additional boolean:=false;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','FORBIDDEN','source','identity'); END IF;

  IF p6one_verified_tenant_admin.active_platform_principal() THEN
    RETURN p6one_verified_tenant_admin.demo_business_decision(
      p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id);
  END IF;

  IF p_module_key = 'commerce' AND upper(p_permission_key) = 'EXPORT' THEN
    IF p_scope_key IS DISTINCT FROM 'reporting' OR p_scope_id IS DISTINCT FROM p_organization_id
       OR NOT coalesce(public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin','manager','member'),false)
       OR NOT public.p6one_authorize(p_organization_id, 'commerce', 'READ')
    THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','commerce_export_scope'); END IF;
    SELECT coalesce(bool_or(g.effect = 'allow' AND g.scope_key = 'reporting' AND g.scope_id = p_organization_id),false),
           coalesce(bool_or(g.effect = 'deny'),false)
      INTO v_has_grant,v_has_deny
      FROM public.canonical_access_grants AS g
      WHERE g.organization_id = p_organization_id AND g.user_id = v_user
        AND g.module_key = 'commerce' AND g.permission_key = 'EXPORT'
        AND ((g.scope_key = 'tenant' AND g.scope_id IS NULL)
          OR (g.scope_key = 'reporting' AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)))
        AND g.revoked_at IS NULL AND g.starts_at <= statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp());
    RETURN jsonb_build_object('allowed',v_has_grant AND NOT v_has_deny,
      'code',CASE WHEN v_has_grant AND NOT v_has_deny THEN 'ALLOW' ELSE 'GRANT_DENIED' END,
      'source',CASE WHEN v_has_deny THEN 'explicit_deny' WHEN v_has_grant THEN 'grant' ELSE 'scope' END);
  END IF;
  v_role:=public.current_organization_role(p_organization_id);
  IF v_role IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','TENANT_DENIED','source','tenant_boundary'); END IF;
  SELECT s.plan_version_id INTO v_plan_version FROM public.platform_subscriptions s
    WHERE s.organization_id=p_organization_id AND s.is_current AND s.status IN ('trialing','active') LIMIT 1;
  IF v_plan_version IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.canonical_plan_entitlements e
    WHERE e.plan_version_id=v_plan_version AND e.entitlement_key='module.'||p_module_key AND e.enabled) THEN
    RETURN jsonb_build_object('allowed',false,'code','ENTITLEMENT_DENIED','source','plan');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp
    WHERE rp.role_key=v_role AND rp.module_key=p_module_key AND rp.permission_key=upper(p_permission_key)) INTO v_has_primary;
  IF NOT v_has_primary AND p_scope_key='project' AND p_scope_id IS NOT NULL
     AND upper(p_permission_key)='READ' AND p_module_key IN ('projects','finance') THEN
    v_has_additional := p6one_admin_project_roles.effective(
      p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id);
  END IF;
  IF NOT v_has_primary AND NOT v_has_additional THEN
    RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())),
    EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) INTO v_has_deny,v_has_grant;
  IF v_has_deny THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny'); END IF;
  IF v_has_additional OR (NOT v_has_grant AND p_scope_key='project' AND p_scope_id IS NOT NULL
     AND upper(p_permission_key)='READ' AND p_module_key IN ('projects','finance')
     AND p6one_admin_project_roles.effective(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)) THEN
    RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','additional_project_role');
  END IF;
  IF p_scope_key<>'tenant' AND p_scope_id IS NOT NULL AND NOT v_has_grant THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
  END IF;
  RETURN jsonb_build_object('allowed',true,'code','ALLOW','source',CASE WHEN v_has_grant THEN 'grant' ELSE 'role' END);
END $function$;

NOTIFY pgrst,'reload schema';
COMMIT;
