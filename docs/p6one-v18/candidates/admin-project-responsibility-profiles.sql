-- Persist project responsibilities in the audited canonical assignment lifecycle.
-- These profiles confer no permissions. The resolver is intentionally unchanged.
BEGIN;
DO $precondition$
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_project_roles.operate(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)'))) IS DISTINCT FROM '584357eb7ed00c4ba7edc7e040e13f00'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_project_roles.require_delegable(uuid,uuid,uuid,text,timestamptz,timestamptz,timestamptz)'))) IS DISTINCT FROM '3081cb28034d0769e67729c16b1cdbb4'
 OR coalesce(md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_project_roles.list(uuid,uuid)'))),'') NOT IN
    ('eecb3892ff98482923302402a53a4207','2738f1894043ca678aa5e251aeb5398a')
 OR EXISTS (SELECT FROM public.canonical_role_registry WHERE role_key IN ('project_director','project_manager')
   AND (platform_role OR rank<>0
    OR fr_label<>CASE role_key WHEN 'project_director' THEN 'Directeur de projets' ELSE 'Chef de projet' END))
 OR EXISTS (SELECT FROM public.canonical_role_permissions WHERE role_key IN ('project_director','project_manager'))
 THEN RAISE EXCEPTION 'PROJECT_RESPONSIBILITY_BASELINE_DRIFT'; END IF;
END
$precondition$;

ALTER TABLE public.canonical_role_registry
 DROP CONSTRAINT canonical_role_registry_role_key_check,
 ADD CONSTRAINT canonical_role_registry_role_key_check CHECK (role_key IN (
  'platform_founder','tenant_owner','tenant_admin','manager','member','external','project_director','project_manager'));
INSERT INTO public.canonical_role_registry(role_key,fr_label,platform_role,rank) VALUES
 ('project_director','Directeur de projets',false,0),('project_manager','Chef de projet',false,0)
 ON CONFLICT (role_key) DO NOTHING;
ALTER TABLE p6one_admin_project_roles.assignments
 DROP CONSTRAINT assignments_check,
 ADD CONSTRAINT assignments_check CHECK (
  (recipient_role_key='external' AND role_key IN ('member','manager'))
  OR (recipient_role_key='member' AND role_key='manager')
  OR (recipient_role_key IN ('member','manager') AND role_key IN ('project_director','project_manager'))
 );

CREATE FUNCTION p6one_admin_project_roles.responsibilities_available(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $offer$
 SELECT EXISTS (
   SELECT FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
     option(module_key text,permission_key text,scope_key text)
   WHERE option.module_key='projects' AND option.permission_key='READ' AND option.scope_key='project'
 )
$offer$;

CREATE OR REPLACE FUNCTION p6one_admin_project_roles.require_delegable(
 p_tenant uuid,p_recipient uuid,p_project uuid,p_role text,p_start timestamptz,p_end timestamptz,p_actor_end timestamptz
)
RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $authority$
DECLARE
 v_actor uuid := auth.uid();
 v_responsibility boolean := p_role IN ('project_director','project_manager');
 v_now timestamptz := statement_timestamp();
BEGIN
 IF NOT EXISTS(SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project)
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF (p_actor_end IS NOT NULL AND (p_end IS NULL OR p_end>p_actor_end))
    OR (v_responsibility AND NOT p6one_admin_project_roles.responsibilities_available(p_tenant))
    OR (NOT v_responsibility AND NOT EXISTS (
      SELECT FROM jsonb_to_recordset(p6one_admin_project_roles.catalog(p_tenant)->'profiles') roles(role_key text)
      WHERE roles.role_key=p_role
    ))
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF EXISTS (
   SELECT FROM (
     SELECT module_key FROM p6one_admin_project_roles.permissions(p_role)
     UNION ALL SELECT 'projects' WHERE v_responsibility
   ) action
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
   JOIN (
     SELECT module_key FROM p6one_admin_project_roles.permissions(p_role)
     UNION ALL SELECT 'projects' WHERE v_responsibility
   ) action ON action.module_key=g.module_key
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
   OR (p_action='create' AND (p_project IS NULL OR p_role IS NULL OR p_role NOT IN ('member','manager','project_director','project_manager')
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
 WHERE m.organization_id=p_tenant AND m.user_id=v_user
   AND (m.role IN ('member','user','external')
    OR (m.role='manager' AND v_role IN ('project_director','project_manager')))
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_recipient_role := CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END;

 IF p_action IN ('create','extend','reactivate') THEN
   IF NOT ((v_recipient_role='external' AND v_role IN ('member','manager'))
        OR (v_recipient_role='member' AND v_role='manager')
        OR (v_recipient_role IN ('member','manager') AND v_role IN ('project_director','project_manager')))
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

CREATE OR REPLACE FUNCTION p6one_admin_project_roles.list(p_tenant uuid,p_recipient uuid)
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
   WHERE a.organization_id=p_tenant AND a.user_id=p_recipient AND a.role_key IN ('member','manager')
     AND (public.p6one_authorize(p_tenant,'projects','READ','project',a.project_id) IS TRUE OR a.created_by=auth.uid())
   ORDER BY a.created_at DESC,a.id LIMIT 101
 ) entries;
 IF jsonb_array_length(v_rows)>100 THEN RAISE EXCEPTION 'SOURCE_OF_TRUTH_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'rows',v_rows);
END
$list$;

CREATE FUNCTION p6one_admin_project_roles.list_with_responsibilities(p_tenant uuid,p_recipient uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $list$
DECLARE
 v_rows jsonb;
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_recipient IS NULL OR p_recipient=auth.uid() OR NOT EXISTS (
   SELECT FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
   WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role IN ('member','user','external','manager')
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

CREATE FUNCTION public.p6_admin_project_role_profiles(p_tenant uuid,p_recipient uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $rpc$
DECLARE
 v_assignments jsonb;
 v_catalog jsonb;
BEGIN
 v_assignments:=p6one_admin_project_roles.list_with_responsibilities(p_tenant,p_recipient);
 v_catalog:=p6one_admin_project_roles.catalog(p_tenant);
 IF p6one_admin_project_roles.responsibilities_available(p_tenant) THEN
  v_catalog:=jsonb_set(v_catalog,'{profiles}',v_catalog->'profiles'||jsonb_build_array(
    jsonb_build_object('role_key','project_director','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb),
    jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb)
  ));
 END IF;
 RETURN jsonb_build_object('assignments',v_assignments,'catalog',v_catalog);
END
$rpc$;
REVOKE ALL ON FUNCTION p6one_admin_project_roles.responsibilities_available(uuid),
 p6one_admin_project_roles.list_with_responsibilities(uuid,uuid),
 public.p6_admin_project_role_profiles(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_project_role_profiles(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
