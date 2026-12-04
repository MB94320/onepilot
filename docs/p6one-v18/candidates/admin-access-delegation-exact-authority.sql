-- Admit only audited, exact grants supported by the existing delegation catalogue.
-- No grants, roles, entitlements, policies or public signatures are installed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF EXISTS(
   SELECT FROM (VALUES
    ('public.p6one_authorization_decision(uuid,text,text,text,uuid)','b8876148a4826030bb5e6deac0b08bed'),
    ('public.p6one_authorize(uuid,text,text,text,uuid)','f3007da2faa38dcfb1daf34b60142075'),
    ('p6one_admin_access_delegation.supported(text,text,text)','b74d3af57cddc1062abc1a6532ce2e96'),
    ('p6one_admin_access_delegation.project_consumer_scopes()','d34784bbfdd58374841f5508d560f97a'),
    ('p6one_admin_access_delegation.project_submodule_contracts()','5cc1834ea68806d456d2bc73a259b657'),
    ('p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)','4fdad966e9b1c9b587b3250cea2c38f9'),
    ('p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)','0a0da139d7bb717eee9c389d1dfae0da'),
    ('p6one_admin_access_delegation.tenant_submodule_contracts()','23f9650bce49b8cda984e106c86e6728'),
    ('p6one_admin_access_delegation.tenant_submodule_membership(uuid,uuid,uuid,text)','c999dbbc43ca686a353413faee86f380'),
    ('p6one_admin_access_delegation.governance_membership(uuid,uuid,uuid)','1bdc53c4868ed1ffd77ad82abedfe33d'),
    ('p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid)','0ff4ed7c0c3374ac50690512286cac3d'),
    ('p6one_pilotage_access_registry.delegated_view(uuid)','03119cc51e94a406fc0f8470231b6c6e'),
    ('p6one_session_read.require_active(boolean)','a4ae23ce3633eaf541101cd4d3cb4745')
   ) expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) OR to_regprocedure('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)') IS NOT NULL
   OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
   OR (SELECT count(*) FROM pg_proc p WHERE oid IN (
      to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)'),
      to_regprocedure('p6one_pilotage_access_registry.delegated_view(uuid)')
    ) AND p.prosecdef AND p.proowner=current_user::regrole)<>2
   OR (SELECT count(*) FROM pg_class c WHERE c.oid IN (
      to_regclass('public.canonical_access_grants'),to_regclass('public.canonical_audit_events')
    ) AND c.relrowsecurity
    AND NOT EXISTS(SELECT FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd<>'r')
    AND NOT EXISTS(SELECT FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
      WHERE has_table_privilege(r.role_name,c.oid,'TRUNCATE')) )<>2
 THEN RAISE EXCEPTION 'ADM_EXACT_AUTHORITY_BASELINE_DRIFT'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_access_delegation.exact_authority(
 p_tenant uuid,p_module text,p_permission text,p_scope text,p_object uuid
) RETURNS text LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $resolve$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=statement_timestamp();
 v_tenant_scope boolean;
 v_legacy_scope text;
 v_project_contract boolean;
 v_requires_project_read boolean;
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR p_object IS NULL OR p_scope IS NULL OR p_scope='tenant'
    OR p_permission NOT IN ('READ','WRITE','APPROVE')
    OR p6one_admin_access_delegation.supported(p_module,p_permission,p_scope) IS NOT TRUE
    OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
 THEN RETURN NULL; END IF;
 SELECT true,c.founder_authority_scope INTO v_tenant_scope,v_legacy_scope
 FROM p6one_admin_access_delegation.tenant_submodule_contracts() c
 WHERE c.scope_key=p_scope AND c.module_key=p_module AND c.permission_key=p_permission;
 v_tenant_scope:=coalesce(v_tenant_scope,false);
 IF v_tenant_scope THEN
   IF p_object IS DISTINCT FROM p_tenant THEN RETURN NULL; END IF;
 ELSE
   SELECT c.requires_project_read INTO v_requires_project_read
   FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=p_scope;
   IF NOT FOUND OR NOT EXISTS(SELECT FROM public.project_projects p
      WHERE p.organization_id=p_tenant AND p.id=p_object AND p.archived_at IS NULL)
   THEN RETURN NULL; END IF;
   v_project_contract:=EXISTS(SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
    WHERE c.scope_key=p_scope);
   IF v_project_contract AND NOT EXISTS(SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
     WHERE c.scope_key=p_scope AND c.module_key=p_module AND c.permission_key=p_permission
       AND c.organization_id=p_tenant AND c.project_id=p_object)
   THEN RETURN NULL; END IF;
   -- The specialist routes still enforce their prerequisites. This also keeps
   -- a catalogue exception from granting access to the primary project.
   IF v_requires_project_read AND public.p6one_authorize(p_tenant,'projects','READ','project',p_object) IS NOT TRUE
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
     AND (NOT coalesce(v_project_contract,false) OR
       p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,v_actor,p_module,p_scope,p_object))
     AND CASE WHEN p_scope='projects.governance' AND p_permission IN ('WRITE','APPROVE')
          THEN p6one_admin_access_delegation.governance_membership(p_tenant,g.id,v_actor)
        WHEN p_permission='APPROVE' AND p_module='projects' AND p_scope='project'
          THEN p6one_admin_access_delegation.effective_approval(p_tenant,g.id,v_actor,p_object)
        ELSE p_permission='READ' END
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
 RETURN 'exact_delegation';
EXCEPTION WHEN insufficient_privilege THEN RETURN NULL;
END
$resolve$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)');
 v_definition text;
 v_before constant text:=$anchor$  IF NOT v_has_primary AND NOT v_has_additional THEN
    RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
  END IF;$anchor$;
 v_after constant text:=$anchor$  IF NOT v_has_primary AND NOT v_has_additional THEN
    CASE p6one_admin_access_delegation.exact_authority(p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id)
    WHEN 'exact_delegation' THEN RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','exact_delegation');
    WHEN 'explicit_deny' THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny');
    WHEN 'consumer_guard' THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','consumer_guard');
    ELSE RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
    END CASE;
  END IF;$anchor$;
BEGIN
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,v_before)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_EXACT_AUTHORITY_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_before,v_after);
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM 'dd9549604d1cd40aeebab2800493c4e2'
 THEN RAISE EXCEPTION 'ADM_EXACT_AUTHORITY_RESULT_DRIFT'; END IF;
END
$patch$;
COMMIT;
