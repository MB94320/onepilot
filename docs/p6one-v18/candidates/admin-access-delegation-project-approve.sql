-- Unapplied candidate. Extend reviewed consumers with Projects APPROVE on a single project.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','f87eb1a9fbb927da4cd8e4a159d33042'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','f475c4d16c8035869c90d16465fef6aa'),
   ('p6one_admin_access_delegation.options(uuid)','f03f32e67be9e0fac48018cceb07b52a'),
   ('p6one_admin_access_delegation.supported(text,text,text)','5ea4bf5f9905ce9448f40a1a647e9ea4'),
   ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','d79c599402d418338a2fb3d2c2b3cf3d')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_BASELINE_DRIFT'; END IF;
 IF NOT EXISTS (SELECT FROM public.canonical_permission_registry WHERE permission_key='APPROVE')
  OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
  OR to_regprocedure('p6one_admin_access_delegation.approval_membership(uuid,uuid,uuid)') IS NOT NULL
  OR to_regprocedure('p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_access_delegation.approval_membership(p_tenant uuid,p_grant uuid,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $membership$
 SELECT EXISTS (
   SELECT FROM public.canonical_audit_events e
   JOIN public.organization_members m ON m.organization_id=e.organization_id AND m.user_id=p_user
   WHERE e.organization_id=p_tenant AND e.target_id=p_grant AND e.target_type='grant'
     AND e.action_key='admin.access_delegation.create' AND e.result='success'
     AND e.metadata->'after'->>'permission_key'='APPROVE'
     AND e.metadata->>'recipient_role_at_action'=m.role
     AND e.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from m.created_at))
     AND e.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from m.starts_at))
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 )
$membership$;

CREATE FUNCTION p6one_admin_access_delegation.effective_approval(p_tenant uuid,p_grant uuid,p_user uuid,p_project uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $approval$
BEGIN
 IF p_user IS DISTINCT FROM auth.uid() OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p_project IS NULL
  OR NOT p6one_admin_access_delegation.approval_membership(p_tenant,p_grant,p_user)
  OR NOT EXISTS (SELECT FROM public.project_projects
       WHERE organization_id=p_tenant AND id=p_project AND archived_at IS NULL)
  OR NOT public.p6one_authorize(p_tenant,'projects','READ','project',p_project)
  OR EXISTS (
    SELECT FROM public.canonical_access_grants g
    WHERE g.organization_id=p_tenant AND g.user_id=p_user AND g.module_key='projects'
      AND g.permission_key IN ('READ','APPROVE') AND g.effect='deny' AND g.revoked_at IS NULL
      AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
      AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
         OR (g.scope_key='project' AND (g.scope_id IS NULL OR g.scope_id=p_project)))
   ) THEN RETURN false; END IF;
 RETURN p6one_session_read.require_active(true) IS NOT NULL;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$approval$;

REVOKE ALL ON FUNCTION p6one_admin_access_delegation.approval_membership(uuid,uuid,uuid),
 p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

DO $functions$
DECLARE source text;
BEGIN
 source := pg_get_functiondef('p6one_admin_access_delegation.supported(text,text,text)'::regprocedure);
 source := replace(source,$old$SELECT p_permission='READ' AND ((p_scope='project' AND p_module IN ('projects','finance'))
     OR (p_scope='projects.planning' AND p_module='projects'))$old$,$new$SELECT EXISTS (SELECT FROM (VALUES
     ('projects','READ','project'),
     ('finance','READ','project'),
     ('projects','READ','projects.planning'),
     ('projects','APPROVE','project')
   ) AS consumers(module_key,permission_key,scope_key)
   WHERE consumers.module_key=p_module AND consumers.permission_key=p_permission AND consumers.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry WHERE permission_key=p_permission)$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_access_delegation.supported(text,text,text)'::regprocedure)
     IS DISTINCT FROM '72525f6e75a522b705198abbcd041044'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: supported'; END IF;
 source := pg_get_functiondef('p6one_admin_access_delegation.options(uuid)'::regprocedure);
 source := replace(source,$old$'permission_key','READ','scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key$old$,$new$'permission_key',permission.permission_key,'scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key,permission.permission_key$new$);
 source := replace(source,$old$   CROSS JOIN (VALUES ('project'),('projects.planning')) catalog(scope_key)
   WHERE p6one_admin_access_delegation.supported(m.module_key,'READ',catalog.scope_key)$old$,$new$   CROSS JOIN (VALUES ('project'),('projects.planning')) catalog(scope_key)
   JOIN public.canonical_permission_registry permission
     ON p6one_admin_access_delegation.supported(m.module_key,permission.permission_key,catalog.scope_key)
   WHERE public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,'tenant',NULL) IS TRUE$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_access_delegation.options(uuid)'::regprocedure)
     IS DISTINCT FROM '086df63d6509664a915ee7d21a161880'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: options'; END IF;
 source := pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure);
 source := replace(source,$old$ v_module text;
 v_scope text;$old$,$new$ v_module text;
 v_permission text;
 v_scope text;$new$);
 source := replace(source,$old$   v_module := p_module;
   v_scope$old$,$new$   v_module := p_module;
   v_permission := p_permission;
   v_scope$new$);
 source := replace(source,$old$     AND g.effect='allow' AND g.permission_key='READ' AND (g.scope_key='project' AND g.module_key IN ('projects','finance')
       OR g.scope_key='projects.planning' AND g.module_key='projects') AND g.scope_id IS NOT NULL$old$,$new$     AND g.effect='allow' AND p6one_admin_access_delegation.supported(g.module_key,g.permission_key,g.scope_key)
     AND g.scope_id IS NOT NULL$new$);
 source := replace(source,$old$   v_module := v_grant.module_key;
   v_scope$old$,$new$   v_module := v_grant.module_key;
   v_permission := v_grant.permission_key;
   v_scope$new$);
 source := replace(source,$old$     OR p6one_admin_access_delegation.supported(v_module,'READ',v_scope) IS NOT TRUE$old$,$new$     OR (p_action='extend' AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership(p_tenant,v_grant.id,v_user))
     OR p6one_admin_access_delegation.supported(v_module,v_permission,v_scope) IS NOT TRUE$new$);
 source := replace(source,$old$     OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id)$old$,$new$     OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND (v_permission<>'APPROVE' OR p.archived_at IS NULL))$new$);
 source := replace(source,$old$     OR public.p6one_authorize(p_tenant,v_module,'SHARE','project',v_scope_id) IS NOT TRUE$old$,$new$     OR public.p6one_authorize(p_tenant,v_module,'SHARE','project',v_scope_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,v_permission,'project',v_scope_id) IS NOT TRUE$new$);
 source := replace(source,$old$         AND rp.module_key=v_module AND rp.permission_key='READ')$old$,$new$         AND rp.module_key=v_module AND rp.permission_key=v_permission)$new$);
 source := replace(source,$old$   -- An ordinary admin must hold independent READ and SHARE support for the whole window.$old$,$new$   -- An ordinary admin must hold each permission independently for the whole window.$new$);
 source := replace(source,$old$     SELECT FROM (VALUES ('READ'),('SHARE')) required(permission_key)$old$,$new$     SELECT FROM (SELECT DISTINCT unnest(ARRAY['READ','SHARE',v_permission]) AS permission_key) required$new$);
 source := replace(source,$old$       AND (g.permission_key='READ' OR (g.user_id=v_actor AND g.permission_key='SHARE' AND g.effect='deny'))$old$,$new$       AND ((g.effect='deny' AND (g.permission_key IN ('READ',v_permission)
              OR (g.user_id=v_actor AND g.permission_key='SHARE')))
            OR (g.effect='allow' AND g.permission_key=v_permission))$new$);
 source := replace(source,$old$     VALUES (p_tenant,v_user,v_module,'READ',v_scope$old$,$new$     VALUES (p_tenant,v_user,v_module,v_permission,v_scope$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure)
     IS DISTINCT FROM '7fe694bad8839c5e41c8bb5ced59e688'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: operate'; END IF;
 source := pg_get_functiondef('public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure);
 source := replace(source,$old$      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) INTO v_has_deny,v_has_grant;$old$,$new$      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
      AND (g.module_key<>'projects' OR g.permission_key<>'APPROVE' OR g.scope_key<>'project'
        OR NOT p6one_admin_access_delegation.provenance(g.organization_id,g.id)
        OR p6one_admin_access_delegation.effective_approval(g.organization_id,g.id,g.user_id,g.scope_id))) INTO v_has_deny,v_has_grant;$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)
     IS DISTINCT FROM '98cb90151432dba3e2b4cf60d9d73975'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: p6one_authorization_decision'; END IF;
END
$functions$;
NOTIFY pgrst,'reload schema';
COMMIT;
