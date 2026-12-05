-- Retain exact audited creator READ while the canonical DAF Overview delegation is in force.
-- No data, grant, role permission, RLS or ACL changes.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_target regprocedure := 'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure;
 v_definition text;
 v_old constant text:=$old$  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp$old$;
 v_new constant text:=$new$  -- A DAF can retain a converted project's original READ scope while their
  -- exact Finance Overview grant is active. The creator audit must come from
  -- the same transaction, actor and continuous membership as the exact grant.
  IF v_role='finance_director' AND p_module_key='projects' AND upper(p_permission_key)='READ'
     AND p_scope_key='project' AND p_scope_id IS NOT NULL THEN
    IF EXISTS (
      SELECT FROM public.canonical_access_grants d
      WHERE d.organization_id=p_organization_id AND d.user_id=v_user
        AND d.module_key='projects' AND d.permission_key='READ' AND d.effect='deny'
        AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_organization_id))
          OR (d.scope_key='project' AND (d.scope_id IS NULL OR d.scope_id=p_scope_id)))
        AND d.revoked_at IS NULL AND d.starts_at<=statement_timestamp()
        AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
    ) THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny'); END IF;
    IF EXISTS (
      SELECT FROM public.canonical_access_grants g
      JOIN public.project_projects p ON p.organization_id=g.organization_id AND p.id=g.scope_id
      JOIN public.organization_members m ON m.organization_id=g.organization_id AND m.user_id=g.user_id
      JOIN public.canonical_audit_events a ON a.organization_id=g.organization_id AND a.target_id=g.scope_id
        AND a.actor_user_id=g.user_id AND a.occurred_at=g.created_at
      WHERE g.organization_id=p_organization_id AND g.user_id=v_user AND g.created_by=v_user
        AND g.module_key='projects' AND g.permission_key='READ' AND g.scope_key='project' AND g.scope_id=p_scope_id
        AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
        AND g.reason='Conversion opportunity: initial project creator access'
        AND g.created_at>=greatest(m.starts_at,m.created_at)
        AND m.role='finance_director' AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
        AND p.archived_at IS NULL
        AND a.action_key='ASSIGN_CONVERTED_PROJECT_CREATOR_SCOPE' AND a.target_type='project' AND a.result='success'
        AND a.metadata @> '{"permissions":["READ"]}'::jsonb
    ) AND public.p6one_authorize(p_organization_id,'finance','READ','finance.overview',p_organization_id) IS TRUE THEN
      RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','audited_project_creator');
    END IF;
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp$new$;
BEGIN
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_target AND prosecdef AND md5(prosrc)='9cf6cb9cdff4437b84890c0208c93e3c')
 THEN RAISE EXCEPTION 'ADM_DAF_PROJECT_AUTHORITY_BASELINE_DRIFT'; END IF;
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid='public.current_organization_role(uuid)'::regprocedure
   AND prosecdef AND md5(prosrc)='c43698decbc6027bb906ad2cc5e408ae')
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('public.canonical_access_grants'::regclass,'public.canonical_audit_events'::regclass)
   AND NOT relrowsecurity)
 OR EXISTS (SELECT FROM pg_policy WHERE polrelid IN ('public.canonical_access_grants'::regclass,'public.canonical_audit_events'::regclass)
   AND polcmd IN ('a','w','*'))
 THEN RAISE EXCEPTION 'ADM_DAF_PROJECT_AUTHORITY_SOURCE_DRIFT'; END IF;
 v_definition:=pg_get_functiondef(v_target);
 IF cardinality(string_to_array(v_definition,v_old)) IS DISTINCT FROM 2
 THEN RAISE EXCEPTION 'ADM_DAF_PROJECT_AUTHORITY_ANCHOR_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_target AND prosecdef AND md5(prosrc)='f6f0c688e6dddb522611975d6bc4a967')
 THEN RAISE EXCEPTION 'ADM_DAF_PROJECT_AUTHORITY_RESULT_DRIFT'; END IF;
END $patch$;

COMMIT;
