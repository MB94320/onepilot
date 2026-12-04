-- Keep scope and grant history. Revoke active grants through the existing operator before rollback.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.supported(text,text,text)','8a36c1b599acbed84ed62b0df247a9aa'),
   ('p6one_admin_access_delegation.options(uuid)','659c6b99dd68b56e2cae0294300465ef'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','cbb0ee025e732021c80e75276ff986ac'),
   ('p6one_admin_access_delegation.managed(uuid,uuid)','ed1a2ff0628e819ef695cd2db45ed87e'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','094e90cc6c59d302ad9d1a849e0de336'),
   ('p6one_pilotage_access_registry.delegated_view(uuid)','85009ae7b8558b77e6dd03399a9e3abe'),
   ('p6one_pilotage_access_registry.read_own(uuid,integer)','49575d7bf417a2884e4c062ce4b04404')
  ) AS expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_BASELINE_DRIFT'; END IF;
END
$preflight$;

DO $rollback$
BEGIN
 IF EXISTS (SELECT FROM public.canonical_access_grants WHERE scope_key='pilotage.access_sharing'
   AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>statement_timestamp()))
 THEN RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_REVOKE_BEFORE_ROLLBACK'; END IF;
END
$rollback$;
DO $functions$
DECLARE source text;
BEGIN
 source := pg_get_functiondef('p6one_admin_access_delegation.supported(text,text,text)'::regprocedure);
 source := replace(source,$old$('projects','APPROVE','project'),
     ('pilotage','READ','pilotage.access_sharing')$old$,$new$('projects','APPROVE','project')$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.supported(text,text,text)'))) IS DISTINCT FROM '72525f6e75a522b705198abbcd041044' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: supported'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.options(uuid)'::regprocedure);
 source := replace(source,$old$AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE
     AND (catalog.scope_key<>'pilotage.access_sharing' OR (
       public.p6one_authorize(p_tenant,m.module_key,'READ',CASE WHEN public.is_platform_superadmin() THEN 'accès & partage' ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND public.p6one_authorize(p_tenant,m.module_key,'SHARE',CASE WHEN public.is_platform_superadmin() THEN 'accès & partage' ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE))$old$,$new$AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE$new$);
 source := replace(source,$old$(VALUES ('project'),('projects.planning'),('pilotage.access_sharing'))$old$,$new$(VALUES ('project'),('projects.planning'))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.options(uuid)'))) IS DISTINCT FROM '086df63d6509664a915ee7d21a161880' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: options'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure);
 source := replace(source,$old$OR ((g.scope_key IN ('project',v_scope) OR (v_scope='pilotage.access_sharing' AND g.scope_key='accès & partage'))
               AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))$old$,$new$OR (g.scope_key IN ('project',v_scope) AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))$new$);
 source := replace(source,$old$g.permission_key=required.permission_key AND g.scope_key=v_authority_scope$old$,$new$g.permission_key=required.permission_key AND g.scope_key='project'$new$);
 source := replace(source,$old$OR (v_scope<>'pilotage.access_sharing' AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission))$old$,$new$OR NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission)$new$);
 source := replace(source,$old$v_permission,v_authority_scope,v_authority_id)$old$,$new$v_permission,'project',v_scope_id)$new$);
 source := replace(source,$old$'SHARE',v_authority_scope,v_authority_id)$old$,$new$'SHARE','project',v_scope_id)$new$);
 source := replace(source,$old$'READ',v_authority_scope,v_authority_id)$old$,$new$'READ','project',v_scope_id)$new$);
 source := replace(source,$old$OR (v_scope<>'pilotage.access_sharing' AND NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND (v_permission<>'APPROVE' OR p.archived_at IS NULL)))
     OR (v_scope='pilotage.access_sharing' AND (p_ends_at IS NULL OR p_ends_at>v_now+interval '2 hours' OR v_recipient.role<>'external'))$old$,$new$OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND (v_permission<>'APPROVE' OR p.archived_at IS NULL))$new$);
 source := replace(source,$old$IF (p_action='extend' AND v_scope='pilotage.access_sharing'
         AND NOT p6one_pilotage_access_registry.canonical_rule_membership(p_tenant,v_grant.id,v_user))
     OR (p_action='extend' AND v_scope<>'pilotage.access_sharing' AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))$old$,$new$IF (p_action='extend' AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))$new$);
 source := replace(source,$old$OR (m.role='external' AND ((v_module='projects' AND v_scope='projects.planning')
      OR (v_module='pilotage' AND v_scope='pilotage.access_sharing')))$old$,$new$OR (m.role='external' AND v_module='projects' AND v_scope='projects.planning')$new$);
 source := replace(source,$old$ v_authority_scope := CASE WHEN v_scope='pilotage.access_sharing' THEN v_scope ELSE 'project' END;
 v_authority_id := v_scope_id;
 IF v_scope='pilotage.access_sharing' AND public.is_platform_superadmin() IS TRUE THEN
   v_authority_scope := 'accès & partage';
   v_authority_id := NULL;
 END IF;
 IF v_scope='pilotage.access_sharing' AND v_scope_id IS DISTINCT FROM p_tenant THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF v_user=v_actor OR$old$,$new$ IF v_user=v_actor OR$new$);
 source := replace(source,$old$ v_scope text;
 v_authority_scope text;
 v_authority_id uuid;$old$,$new$ v_scope text;$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'))) IS DISTINCT FROM '7fe694bad8839c5e41c8bb5ced59e688' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: operate'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.managed(uuid,uuid)'::regprocedure);
 source := replace(source,$old$(a.permission_key='READ' AND ((a.module_key='projects' AND a.scope_key='projects.planning')
         OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant))))$old$,$new$(a.module_key='projects' AND a.permission_key='READ' AND a.scope_key='projects.planning'))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.managed(uuid,uuid)'))) IS DISTINCT FROM '4934ae5c20e8688cddf1ff4ff52615cb' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: managed'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.read_grant(uuid,uuid)'::regprocedure);
 source := replace(source,$old$(m.role='external' AND a.permission_key='READ' AND ((a.module_key='projects' AND a.scope_key='projects.planning')
         OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant))))$old$,$new$(m.role='external' AND a.module_key='projects' AND a.permission_key='READ' AND a.scope_key='projects.planning'))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.read_grant(uuid,uuid)'))) IS DISTINCT FROM '7a20361e4adb8225b27f2605cbd81513' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: read_grant'; END IF;

 source := pg_get_functiondef('p6one_pilotage_access_registry.delegated_view(uuid)'::regprocedure);
 source := replace(source,$old$ RETURN NOT v_denied AND (v_allowed OR EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_organization_id AND g.user_id=v_actor AND g.module_key='pilotage'
     AND g.permission_key='READ' AND g.scope_key='pilotage.access_sharing' AND g.scope_id=p_organization_id
     AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND g.ends_at>v_now
     AND p6one_pilotage_access_registry.canonical_rule_membership(g.organization_id,g.id,v_actor)
 ));$old$,$new$ RETURN v_allowed AND NOT v_denied;$new$);
 source := replace(source,$old$g.scope_key IN ('tenant',v_submodule,'pilotage.access_sharing')$old$,$new$g.scope_key IN ('tenant',v_submodule)$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_pilotage_access_registry.delegated_view(uuid)'))) IS DISTINCT FROM '1b86af778aeb20f506dcd02905af7686' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: delegated_view'; END IF;

 source := pg_get_functiondef('p6one_pilotage_access_registry.read_own(uuid,integer)'::regprocedure);
 source := replace(source,$old$NOT EXISTS (SELECT FROM visible OFFSET p_limit LIMIT 1)$old$,$new$(SELECT count(*) FROM inspected)<=p_limit$new$);
 source := replace(source,$old$SELECT * FROM visible ORDER BY created_at DESC,id LIMIT p_limit$old$,$new$SELECT * FROM inspected ORDER BY created_at DESC,id LIMIT p_limit$new$);
 source := replace(source,$old$  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1
 ), own_canonical AS MATERIALIZED (
  SELECT g.id,g.created_at,g.starts_at,g.ends_at,g.revoked_at AS archived_at,g.effect::text,'active'::text AS status
  FROM public.canonical_access_grants g
  WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='pilotage'
    AND g.permission_key='READ' AND g.scope_key='pilotage.access_sharing' AND g.scope_id=p_tenant
    AND g.effect='allow' AND p6one_pilotage_access_registry.canonical_rule_membership(g.organization_id,g.id,v_actor)
  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1
 ), visible AS MATERIALIZED (
  SELECT * FROM (SELECT * FROM inspected UNION ALL SELECT * FROM own_canonical) scoped
  ORDER BY created_at DESC,id LIMIT p_limit+1$old$,$new$  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_pilotage_access_registry.read_own(uuid,integer)'))) IS DISTINCT FROM '1ee73421ec21afebcc9b929057eb4fb3' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: read_own'; END IF;
END
$functions$;

DROP FUNCTION p6one_pilotage_access_registry.canonical_rule_membership(uuid,uuid,uuid);
DO $offer_patch$
DECLARE target regprocedure := 'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'::regprocedure;
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=target)) IS DISTINCT FROM '89cbdca737702da067475b4049e206cb' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_OFFER_BASELINE_DRIFT';
 END IF;
 EXECUTE replace(pg_get_functiondef(target),$old$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_scope='pilotage.access_sharing' THEN
  RETURN p6one_admin_access_delegation.pilotage_offer(p_tenant,p_recipient,p_scope_id);
 END IF;$old$,$new$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);$new$);
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=target)) IS DISTINCT FROM '97408099120fd32992a7582af6a44682' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_OFFER_PATCH_DRIFT';
 END IF;
END
$offer_patch$;
DROP FUNCTION p6one_admin_access_delegation.pilotage_offer(uuid,uuid,uuid);
COMMIT;
