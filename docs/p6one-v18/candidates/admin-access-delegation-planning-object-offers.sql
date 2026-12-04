-- Read-only exact Planning delegation offers using the existing canonical project authority.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)')) IS DISTINCT FROM 'f87eb1a9fbb927da4cd8e4a159d33042'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)')) IS DISTINCT FROM '7fe694bad8839c5e41c8bb5ced59e688'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.options(uuid)')) IS DISTINCT FROM '086df63d6509664a915ee7d21a161880'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.supported(text,text,text)')) IS DISTINCT FROM '72525f6e75a522b705198abbcd041044'
 THEN RAISE EXCEPTION 'ADM_OBJECT_OFFER_SCOPE_BASELINE_DRIFT'; END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.object_options(p_tenant uuid, p_recipient uuid, p_scope text, p_scope_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_source_role text;
 v_actor_end timestamptz;
 v_recipient_end timestamptz;
 v_result jsonb;
BEGIN
 v_authority := p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_scope IS NULL OR p_scope NOT IN ('project','projects.planning') OR p_scope_id IS NULL OR NOT EXISTS (
   SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id
     AND (public.p6one_authorize(p_tenant,'projects','READ','project',p_scope_id) IS TRUE
       OR (p_scope='project' AND public.p6one_authorize(p_tenant,'finance','READ','project',p_scope_id) IS TRUE))
 ) OR NOT EXISTS (
   SELECT FROM public.canonical_scope_registry s WHERE s.scope_key=p_scope AND s.resource_bound
 ) OR p_recipient IS NULL OR p_recipient=v_actor THEN
   RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT m.ends_at INTO v_actor_end FROM public.organization_members m
 WHERE m.organization_id=p_tenant AND m.user_id=v_actor
   AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_authority
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now);
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT CASE m.role WHEN 'user' THEN 'member' ELSE m.role END,m.ends_at
 INTO v_source_role,v_recipient_end FROM public.organization_members m
 JOIN public.organizations o ON o.id=m.organization_id
 WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND (m.role IN ('manager','member','user') OR (m.role='external' AND p_scope='projects.planning'))
   AND m.user_id IS DISTINCT FROM o.owner_user_id AND m.status='active'
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=v_now
   AND (m.ends_at IS NULL OR m.ends_at>v_now)
   AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_recipient);
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 -- The running command is the source of supported tuples, not the set of registry keys.
 -- A new registry key does not advertise an action without a consumed command contract.
 WITH module_options AS (
   SELECT reviewed.module_key,reviewed.permission_key,reviewed.scope_key
   FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
     AS reviewed(module_key text,permission_key text,scope_key text)
   JOIN public.canonical_permission_registry permissions USING (permission_key)
   JOIN public.canonical_scope_registry scopes USING (scope_key)
   WHERE reviewed.scope_key=p_scope
     AND p6one_admin_access_delegation.supported(reviewed.module_key,reviewed.permission_key,reviewed.scope_key)
     AND EXISTS (
       SELECT FROM public.canonical_role_permissions rp
       WHERE rp.role_key=v_source_role AND rp.module_key=reviewed.module_key AND rp.permission_key=reviewed.permission_key
     )
     AND (reviewed.permission_key<>'APPROVE' OR EXISTS (
       SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id AND p.archived_at IS NULL
     ))
     AND public.p6one_authorize(p_tenant,reviewed.module_key,reviewed.permission_key,'project',p_scope_id) IS TRUE
     AND public.p6one_authorize(p_tenant,reviewed.module_key,'READ','project',p_scope_id) IS TRUE
     AND public.p6one_authorize(p_tenant,reviewed.module_key,'SHARE','project',p_scope_id) IS TRUE
 ), proposed AS (
   SELECT mo.*,
     least(v_actor_end,v_recipient_end,proof.proof_end,next_rule.rule_start) AS max_ends_at
   FROM module_options mo
   CROSS JOIN LATERAL (
     SELECT count(*) FILTER (WHERE support.grants>0) AS supported_count,min(support.proof_end) AS proof_end
     FROM (SELECT DISTINCT permission_key FROM unnest(ARRAY['READ','SHARE',mo.permission_key]) permission(permission_key)) required
     CROSS JOIN LATERAL (
       SELECT count(*) AS grants,CASE WHEN bool_or(g.ends_at IS NULL) THEN NULL ELSE max(g.ends_at) END AS proof_end
       FROM public.canonical_access_grants g
       WHERE public.is_platform_superadmin() IS NOT TRUE
         AND g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=mo.module_key
         AND g.permission_key=required.permission_key AND g.scope_key='project'
         AND (g.scope_id IS NULL OR g.scope_id=p_scope_id) AND g.effect='allow'
         AND g.revoked_at IS NULL AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
         AND NOT p6one_admin_access_delegation.provenance(p_tenant,g.id)
     ) support
   ) proof
   CROSS JOIN LATERAL (
     SELECT min(g.starts_at) AS rule_start FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id IN (p_recipient,v_actor) AND g.module_key=mo.module_key
       AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>v_now)
       AND (
         (g.effect='deny' AND (
             (g.permission_key IN ('READ',mo.permission_key) OR (g.user_id=v_actor AND g.permission_key='SHARE'))
             AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
               OR (g.scope_key IN ('project',p_scope) AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)))))
         OR (g.effect='allow' AND g.user_id=p_recipient AND g.permission_key=mo.permission_key
           AND g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_scope_id))
       )
   ) next_rule
   WHERE public.is_platform_superadmin() IS TRUE OR proof.supported_count = CASE WHEN mo.permission_key IN ('READ','SHARE') THEN 2 ELSE 3 END
 )
 SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.module_key,p.permission_key,p.scope_key),'[]'::jsonb) INTO v_result
 FROM proposed p WHERE p.max_ends_at IS NULL OR p.max_ends_at>v_now;

 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'scope_key',p_scope,
   'scope_id',p_scope_id,'checked_at',v_now,'options',v_result);
END
$function$;

DO $verification$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)')) IS DISTINCT FROM '97408099120fd32992a7582af6a44682'
 THEN RAISE EXCEPTION 'ADM_OBJECT_OFFER_SCOPE_RESULT_DRIFT'; END IF;
END
$verification$;
NOTIFY pgrst,'reload schema';
COMMIT;
