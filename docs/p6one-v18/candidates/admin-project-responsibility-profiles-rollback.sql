-- Disable the new operations and retain any recorded responsibility and its audit.
-- Retained catalogue keys remain inert: nothing assigns canonical permissions to them.
BEGIN;
DO $precondition$
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)'))) IS DISTINCT FROM 'c2126ee4465ba7ee9756bcf6008977a6'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_project_roles.require_delegable(uuid,uuid,uuid,text,timestamptz,timestamptz,timestamptz)'))) IS DISTINCT FROM 'a81b8ea78fe66575db8554cd74ca5bdc'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_project_roles.list(uuid,uuid)'))) IS DISTINCT FROM '2738f1894043ca678aa5e251aeb5398a'
 THEN RAISE EXCEPTION 'PROJECT_RESPONSIBILITY_ROLLBACK_DRIFT'; END IF;
END
$precondition$;
DROP FUNCTION public.p6_admin_project_role_profiles(uuid,uuid);
DROP FUNCTION p6one_admin_project_roles.list_with_responsibilities(uuid,uuid);
CREATE OR REPLACE FUNCTION p6one_admin_project_roles.require_delegable(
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
CREATE OR REPLACE FUNCTION p6one_admin_project_roles.operate(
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
DROP FUNCTION p6one_admin_project_roles.responsibilities_available(uuid);
-- Keep the filtered legacy reader so recorded rows do not break legacy clients.
NOTIFY pgrst,'reload schema';
COMMIT;
