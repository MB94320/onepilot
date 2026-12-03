-- Unapplied candidate. Restores preceding functions after managed approvals are revoked or expired.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','f87eb1a9fbb927da4cd8e4a159d33042'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','7fe694bad8839c5e41c8bb5ced59e688'),
   ('p6one_admin_access_delegation.options(uuid)','086df63d6509664a915ee7d21a161880'),
   ('p6one_admin_access_delegation.supported(text,text,text)','72525f6e75a522b705198abbcd041044'),
   ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','98cb90151432dba3e2b4cf60d9d73975')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_BASELINE_DRIFT'; END IF;
 LOCK TABLE public.canonical_access_grants IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS (
  SELECT FROM public.canonical_access_grants g
  WHERE g.module_key='projects' AND g.permission_key='APPROVE' AND g.scope_key='project'
    AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
    AND p6one_admin_access_delegation.provenance(g.organization_id,g.id)
 ) THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_REVOKE_FIRST'; END IF;
END
$preflight$;


DO $functions$
DECLARE source text;
BEGIN
 source := pg_get_functiondef('public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure);
 source := replace(source,$old$      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
      AND (g.module_key<>'projects' OR g.permission_key<>'APPROVE' OR g.scope_key<>'project'
        OR NOT p6one_admin_access_delegation.provenance(g.organization_id,g.id)
        OR p6one_admin_access_delegation.effective_approval(g.organization_id,g.id,g.user_id,g.scope_id))) INTO v_has_deny,v_has_grant;$old$,$new$      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) INTO v_has_deny,v_has_grant;$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)
     IS DISTINCT FROM 'd79c599402d418338a2fb3d2c2b3cf3d'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: p6one_authorization_decision'; END IF;
 source := pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure);
 source := replace(source,$old$     VALUES (p_tenant,v_user,v_module,v_permission,v_scope$old$,$new$     VALUES (p_tenant,v_user,v_module,'READ',v_scope$new$);
 source := replace(source,$old$       AND ((g.effect='deny' AND (g.permission_key IN ('READ',v_permission)
              OR (g.user_id=v_actor AND g.permission_key='SHARE')))
            OR (g.effect='allow' AND g.permission_key=v_permission))$old$,$new$       AND (g.permission_key='READ' OR (g.user_id=v_actor AND g.permission_key='SHARE' AND g.effect='deny'))$new$);
 source := replace(source,$old$     SELECT FROM (SELECT DISTINCT unnest(ARRAY['READ','SHARE',v_permission]) AS permission_key) required$old$,$new$     SELECT FROM (VALUES ('READ'),('SHARE')) required(permission_key)$new$);
 source := replace(source,$old$   -- An ordinary admin must hold each permission independently for the whole window.$old$,$new$   -- An ordinary admin must hold independent READ and SHARE support for the whole window.$new$);
 source := replace(source,$old$         AND rp.module_key=v_module AND rp.permission_key=v_permission)$old$,$new$         AND rp.module_key=v_module AND rp.permission_key='READ')$new$);
 source := replace(source,$old$     OR public.p6one_authorize(p_tenant,v_module,'SHARE','project',v_scope_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,v_module,v_permission,'project',v_scope_id) IS NOT TRUE$old$,$new$     OR public.p6one_authorize(p_tenant,v_module,'SHARE','project',v_scope_id) IS NOT TRUE$new$);
 source := replace(source,$old$     OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND (v_permission<>'APPROVE' OR p.archived_at IS NULL))$old$,$new$     OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id)$new$);
 source := replace(source,$old$     OR (p_action='extend' AND v_permission='APPROVE'
         AND NOT p6one_admin_access_delegation.approval_membership(p_tenant,v_grant.id,v_user))
     OR p6one_admin_access_delegation.supported(v_module,v_permission,v_scope) IS NOT TRUE$old$,$new$     OR p6one_admin_access_delegation.supported(v_module,'READ',v_scope) IS NOT TRUE$new$);
 source := replace(source,$old$   v_module := v_grant.module_key;
   v_permission := v_grant.permission_key;
   v_scope$old$,$new$   v_module := v_grant.module_key;
   v_scope$new$);
 source := replace(source,$old$     AND g.effect='allow' AND p6one_admin_access_delegation.supported(g.module_key,g.permission_key,g.scope_key)
     AND g.scope_id IS NOT NULL$old$,$new$     AND g.effect='allow' AND g.permission_key='READ' AND (g.scope_key='project' AND g.module_key IN ('projects','finance')
       OR g.scope_key='projects.planning' AND g.module_key='projects') AND g.scope_id IS NOT NULL$new$);
 source := replace(source,$old$   v_module := p_module;
   v_permission := p_permission;
   v_scope$old$,$new$   v_module := p_module;
   v_scope$new$);
 source := replace(source,$old$ v_module text;
 v_permission text;
 v_scope text;$old$,$new$ v_module text;
 v_scope text;$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure)
     IS DISTINCT FROM 'f475c4d16c8035869c90d16465fef6aa'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: operate'; END IF;
 source := pg_get_functiondef('p6one_admin_access_delegation.options(uuid)'::regprocedure);
 source := replace(source,$old$   CROSS JOIN (VALUES ('project'),('projects.planning')) catalog(scope_key)
   JOIN public.canonical_permission_registry permission
     ON p6one_admin_access_delegation.supported(m.module_key,permission.permission_key,catalog.scope_key)
   WHERE public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,'tenant',NULL) IS TRUE$old$,$new$   CROSS JOIN (VALUES ('project'),('projects.planning')) catalog(scope_key)
   WHERE p6one_admin_access_delegation.supported(m.module_key,'READ',catalog.scope_key)$new$);
 source := replace(source,$old$'permission_key',permission.permission_key,'scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key,permission.permission_key$old$,$new$'permission_key','READ','scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_access_delegation.options(uuid)'::regprocedure)
     IS DISTINCT FROM 'f03f32e67be9e0fac48018cceb07b52a'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: options'; END IF;
 source := pg_get_functiondef('p6one_admin_access_delegation.supported(text,text,text)'::regprocedure);
 source := replace(source,$old$SELECT EXISTS (SELECT FROM (VALUES
     ('projects','READ','project'),
     ('finance','READ','project'),
     ('projects','READ','projects.planning'),
     ('projects','APPROVE','project')
   ) AS consumers(module_key,permission_key,scope_key)
   WHERE consumers.module_key=p_module AND consumers.permission_key=p_permission AND consumers.scope_key=p_scope)
   AND EXISTS(SELECT FROM public.canonical_permission_registry WHERE permission_key=p_permission)$old$,$new$SELECT p_permission='READ' AND ((p_scope='project' AND p_module IN ('projects','finance'))
     OR (p_scope='projects.planning' AND p_module='projects'))$new$);
 EXECUTE source;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_access_delegation.supported(text,text,text)'::regprocedure)
     IS DISTINCT FROM '5ea4bf5f9905ce9448f40a1a647e9ea4'
 THEN RAISE EXCEPTION 'ADMIN_DELEGATION_PROJECT_APPROVE_PATCH_DRIFT: supported'; END IF;
END
$functions$;
DROP FUNCTION p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid),
 p6one_admin_access_delegation.approval_membership(uuid,uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
