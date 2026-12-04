-- Add one canonical delegation scope without editing the shared authorization engine.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_access_delegation.supported(text,text,text)','72525f6e75a522b705198abbcd041044'),
   ('p6one_admin_access_delegation.options(uuid)','086df63d6509664a915ee7d21a161880'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','7fe694bad8839c5e41c8bb5ced59e688'),
   ('p6one_admin_access_delegation.managed(uuid,uuid)','4934ae5c20e8688cddf1ff4ff52615cb'),
   ('p6one_admin_access_delegation.read_grant(uuid,uuid)','7a20361e4adb8225b27f2605cbd81513'),
   ('p6one_pilotage_access_registry.delegated_view(uuid)','1b86af778aeb20f506dcd02905af7686'),
   ('p6one_pilotage_access_registry.read_own(uuid,integer)','1ee73421ec21afebcc9b929057eb4fb3')
  ) AS expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_BASELINE_DRIFT'; END IF;
END
$preflight$;

INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
 VALUES ('pilotage.access_sharing','Accès et partage',true) ON CONFLICT (scope_key) DO NOTHING;
DO $scope$
BEGIN
 IF NOT EXISTS (SELECT FROM public.canonical_scope_registry
    WHERE scope_key='pilotage.access_sharing' AND fr_label='Accès et partage' AND resource_bound)
 THEN RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_SCOPE_DRIFT'; END IF;
END
$scope$;
CREATE FUNCTION p6one_pilotage_access_registry.canonical_rule_membership(p_tenant uuid,p_grant uuid,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $membership$
 SELECT EXISTS (
   SELECT FROM public.canonical_audit_events e
   JOIN public.organization_members m ON m.organization_id=e.organization_id AND m.user_id=p_user
   WHERE e.organization_id=p_tenant AND e.target_id=p_grant AND e.target_type='grant'
     AND e.action_key='admin.access_delegation.create' AND e.result='success'
     AND e.metadata->'after'->>'user_id'=p_user::text
     AND e.metadata->'after'->>'module_key'='pilotage' AND e.metadata->'after'->>'permission_key'='READ'
     AND e.metadata->'after'->>'scope_key'='pilotage.access_sharing' AND e.metadata->'after'->>'scope_id'=p_tenant::text
     AND m.role='external' AND e.metadata->>'recipient_role_at_action'=m.role
     AND e.metadata->'recipient_membership_created_epoch'=to_jsonb(extract(epoch from m.created_at))
     AND e.metadata->'recipient_membership_started_epoch'=to_jsonb(extract(epoch from m.starts_at))
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 )
$membership$;
REVOKE ALL ON FUNCTION p6one_pilotage_access_registry.canonical_rule_membership(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
DO $functions$
DECLARE source text;
BEGIN
 source := pg_get_functiondef('p6one_admin_access_delegation.supported(text,text,text)'::regprocedure);
 source := replace(source,$old$('projects','APPROVE','project')$old$,$new$('projects','APPROVE','project'),
     ('pilotage','READ','pilotage.access_sharing')$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.supported(text,text,text)'))) IS DISTINCT FROM '8a36c1b599acbed84ed62b0df247a9aa' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: supported'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.options(uuid)'::regprocedure);
 source := replace(source,$old$(VALUES ('project'),('projects.planning'))$old$,$new$(VALUES ('project'),('projects.planning'),('pilotage.access_sharing'))$new$);
 source := replace(source,$old$AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE$old$,$new$AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE
     AND (catalog.scope_key<>'pilotage.access_sharing' OR (
       public.p6one_authorize(p_tenant,m.module_key,'READ',CASE WHEN public.is_platform_superadmin() THEN 'accès & partage' ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND public.p6one_authorize(p_tenant,m.module_key,'SHARE',CASE WHEN public.is_platform_superadmin() THEN 'accès & partage' ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.options(uuid)'))) IS DISTINCT FROM '659c6b99dd68b56e2cae0294300465ef' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: options'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure);
 source := replace(source,$old$ v_scope text;$old$,$new$ v_scope text;
 v_authority_scope text;
 v_authority_id uuid;$new$);
 source := replace(source,$old$ IF v_user=v_actor OR$old$,$new$ v_authority_scope := CASE WHEN v_scope='pilotage.access_sharing' THEN v_scope ELSE 'project' END;
 v_authority_id := v_scope_id;
 IF v_scope='pilotage.access_sharing' AND public.is_platform_superadmin() IS TRUE THEN
   v_authority_scope := 'accès & partage';
   v_authority_id := NULL;
 END IF;
 IF v_scope='pilotage.access_sharing' AND v_scope_id IS DISTINCT FROM p_tenant THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF v_user=v_actor OR$new$);
 source := replace(source,$old$OR (m.role='external' AND v_module='projects' AND v_scope='projects.planning')$old$,$new$OR (m.role='external' AND ((v_module='projects' AND v_scope='projects.planning')
      OR (v_module='pilotage' AND v_scope='pilotage.access_sharing')))$new$);
 source := replace(source,$old$IF (p_action='extend' AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))$old$,$new$IF (p_action='extend' AND v_scope='pilotage.access_sharing'
         AND NOT p6one_pilotage_access_registry.canonical_rule_membership(p_tenant,v_grant.id,v_user))
     OR (p_action='extend' AND v_scope<>'pilotage.access_sharing' AND v_recipient.role='external'
         AND NOT p6one_admin_access_delegation.external_planning_source(p_tenant,v_grant.id,v_user))$new$);
 source := replace(source,$old$OR NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND (v_permission<>'APPROVE' OR p.archived_at IS NULL))$old$,$new$OR (v_scope<>'pilotage.access_sharing' AND NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND (v_permission<>'APPROVE' OR p.archived_at IS NULL)))
     OR (v_scope='pilotage.access_sharing' AND (p_ends_at IS NULL OR p_ends_at>v_now+interval '2 hours' OR v_recipient.role<>'external'))$new$);
 source := replace(source,$old$'READ','project',v_scope_id)$old$,$new$'READ',v_authority_scope,v_authority_id)$new$);
 source := replace(source,$old$'SHARE','project',v_scope_id)$old$,$new$'SHARE',v_authority_scope,v_authority_id)$new$);
 source := replace(source,$old$v_permission,'project',v_scope_id)$old$,$new$v_permission,v_authority_scope,v_authority_id)$new$);
 source := replace(source,$old$OR NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission)$old$,$new$OR (v_scope<>'pilotage.access_sharing' AND NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=CASE WHEN v_recipient.role='user' THEN 'member' ELSE v_recipient.role END
         AND rp.module_key=v_module AND rp.permission_key=v_permission))$new$);
 source := replace(source,$old$g.permission_key=required.permission_key AND g.scope_key='project'$old$,$new$g.permission_key=required.permission_key AND g.scope_key=v_authority_scope$new$);
 source := replace(source,$old$OR (g.scope_key IN ('project',v_scope) AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))$old$,$new$OR ((g.scope_key IN ('project',v_scope) OR (v_scope='pilotage.access_sharing' AND g.scope_key='accès & partage'))
               AND (g.scope_id IS NULL OR g.scope_id=v_scope_id))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'))) IS DISTINCT FROM 'cbb0ee025e732021c80e75276ff986ac' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: operate'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.managed(uuid,uuid)'::regprocedure);
 source := replace(source,$old$(a.module_key='projects' AND a.permission_key='READ' AND a.scope_key='projects.planning'))$old$,$new$(a.permission_key='READ' AND ((a.module_key='projects' AND a.scope_key='projects.planning')
         OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant))))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.managed(uuid,uuid)'))) IS DISTINCT FROM 'ed1a2ff0628e819ef695cd2db45ed87e' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: managed'; END IF;

 source := pg_get_functiondef('p6one_admin_access_delegation.read_grant(uuid,uuid)'::regprocedure);
 source := replace(source,$old$(m.role='external' AND a.module_key='projects' AND a.permission_key='READ' AND a.scope_key='projects.planning'))$old$,$new$(m.role='external' AND a.permission_key='READ' AND ((a.module_key='projects' AND a.scope_key='projects.planning')
         OR (a.module_key='pilotage' AND a.scope_key='pilotage.access_sharing' AND a.scope_id=p_tenant))))$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.read_grant(uuid,uuid)'))) IS DISTINCT FROM '094e90cc6c59d302ad9d1a849e0de336' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: read_grant'; END IF;

 source := pg_get_functiondef('p6one_pilotage_access_registry.delegated_view(uuid)'::regprocedure);
 source := replace(source,$old$g.scope_key IN ('tenant',v_submodule)$old$,$new$g.scope_key IN ('tenant',v_submodule,'pilotage.access_sharing')$new$);
 source := replace(source,$old$ RETURN v_allowed AND NOT v_denied;$old$,$new$ RETURN NOT v_denied AND (v_allowed OR EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_organization_id AND g.user_id=v_actor AND g.module_key='pilotage'
     AND g.permission_key='READ' AND g.scope_key='pilotage.access_sharing' AND g.scope_id=p_organization_id
     AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now AND g.ends_at>v_now
     AND p6one_pilotage_access_registry.canonical_rule_membership(g.organization_id,g.id,v_actor)
 ));$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_pilotage_access_registry.delegated_view(uuid)'))) IS DISTINCT FROM '85009ae7b8558b77e6dd03399a9e3abe' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: delegated_view'; END IF;

 source := pg_get_functiondef('p6one_pilotage_access_registry.read_own(uuid,integer)'::regprocedure);
 source := replace(source,$old$  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1$old$,$new$  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1
 ), own_canonical AS MATERIALIZED (
  SELECT g.id,g.created_at,g.starts_at,g.ends_at,g.revoked_at AS archived_at,g.effect::text,'active'::text AS status
  FROM public.canonical_access_grants g
  WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='pilotage'
    AND g.permission_key='READ' AND g.scope_key='pilotage.access_sharing' AND g.scope_id=p_tenant
    AND g.effect='allow' AND p6one_pilotage_access_registry.canonical_rule_membership(g.organization_id,g.id,v_actor)
  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1
 ), visible AS MATERIALIZED (
  SELECT * FROM (SELECT * FROM inspected UNION ALL SELECT * FROM own_canonical) scoped
  ORDER BY created_at DESC,id LIMIT p_limit+1$new$);
 source := replace(source,$old$SELECT * FROM inspected ORDER BY created_at DESC,id LIMIT p_limit$old$,$new$SELECT * FROM visible ORDER BY created_at DESC,id LIMIT p_limit$new$);
 source := replace(source,$old$(SELECT count(*) FROM inspected)<=p_limit$old$,$new$NOT EXISTS (SELECT FROM visible OFFSET p_limit LIMIT 1)$new$);
 EXECUTE source;
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_pilotage_access_registry.read_own(uuid,integer)'))) IS DISTINCT FROM '49575d7bf417a2884e4c062ce4b04404' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_DELEGATION_PATCH_DRIFT: read_own'; END IF;
END
$functions$;


CREATE FUNCTION p6one_admin_access_delegation.pilotage_offer(p_tenant uuid,p_recipient uuid,p_scope_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $offer$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_recipient_end timestamptz;
 v_actor_end timestamptz;
 v_source_end timestamptz;
 v_max_end timestamptz;
 v_tuple jsonb := jsonb_build_object('module_key','pilotage','permission_key','READ','scope_key','pilotage.access_sharing');
 v_offers jsonb := '[]'::jsonb;
BEGIN
 IF p_scope_id IS DISTINCT FROM p_tenant OR p_recipient IS NULL OR p_recipient IS NOT DISTINCT FROM v_actor THEN
  RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT m.ends_at INTO v_recipient_end
 FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role='external' AND m.user_id IS DISTINCT FROM o.owner_user_id
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_recipient);
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active';
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 v_max_end := least(v_now+interval '2 hours',v_actor_end,v_recipient_end);

 IF public.is_platform_superadmin() IS NOT TRUE THEN
  SELECT CASE WHEN count(*)=2 THEN min(expires) END INTO v_source_end
  FROM (
   SELECT max(coalesce(g.ends_at,'infinity'::timestamptz)) AS expires
   FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='pilotage'
     AND g.permission_key IN ('READ','SHARE') AND g.scope_key='pilotage.access_sharing'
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
     WHERE g.organization_id=p_tenant AND g.user_id IN (v_actor,p_recipient) AND g.module_key='pilotage'
       AND (g.permission_key='READ' OR g.user_id=v_actor AND g.permission_key='SHARE')
       AND g.scope_key IN ('tenant','accès & partage','pilotage.access_sharing')
       AND (g.scope_id IS NULL OR g.scope_id=p_tenant) AND g.effect='deny' AND g.revoked_at IS NULL
       AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
   ) THEN v_offers:=jsonb_build_array(v_tuple||jsonb_build_object('max_ends_at',v_max_end)); END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key','pilotage.access_sharing',
   'scope_id',p_scope_id,'checked_at',v_now,'options',v_offers);
END
$offer$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.pilotage_offer(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
DO $offer_patch$
DECLARE target regprocedure := 'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'::regprocedure;
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=target)) IS DISTINCT FROM '97408099120fd32992a7582af6a44682' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_OFFER_BASELINE_DRIFT';
 END IF;
 EXECUTE replace(pg_get_functiondef(target),$old$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);$old$,$new$ v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_scope='pilotage.access_sharing' THEN
  RETURN p6one_admin_access_delegation.pilotage_offer(p_tenant,p_recipient,p_scope_id);
 END IF;$new$);
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=target)) IS DISTINCT FROM '89cbdca737702da067475b4049e206cb' THEN
   RAISE EXCEPTION 'ADM_PILOTAGE_OFFER_PATCH_DRIFT';
 END IF;
END
$offer_patch$;
COMMIT;
