-- Add action-specific budget authority on one project through the existing delegation catalogue.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF md5(pg_get_functiondef('p6one_finance_period.budget_history_actor(uuid,uuid)'::regprocedure)) IS DISTINCT FROM '7adbdef0741e3cb0fd3d0c6bccf9f5b8'
 OR md5(pg_get_functiondef('p6one_finance_period.read_budget_history(uuid,uuid)'::regprocedure)) IS DISTINCT FROM 'a5b15d0cc3b9d5f29006ea16e15bc600'
 OR md5(pg_get_functiondef('p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint)'::regprocedure)) IS DISTINCT FROM 'c14fa917fcec34af8d89f8c0426f9e7e'
 OR md5(pg_get_functiondef('p6one_finance_period.scope_allowed(uuid,text,text)'::regprocedure)) IS DISTINCT FROM 'efed16615aa449aa0e07760975f42d71'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.project_submodule_contracts()'::regprocedure)) IS DISTINCT FROM '602270a8e7adf3dee4084bb47949e2d1'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.project_consumer_scopes()'::regprocedure)) IS DISTINCT FROM '27e7d02d5efbae1d81074fe2a3612f86'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'::regprocedure)) IS DISTINCT FROM '0ceab0ffbf82ff23bc39e5d8d240c57e'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure)) IS DISTINCT FROM 'b8d85c17f0fb1fc73a8a9a44c494cb6c'
 OR EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.margins')
 THEN RAISE EXCEPTION 'FINANCE_BUDGET_AUTHORITY_DEPENDENCIES_CHANGED'; END IF;
END
$preflight$;

INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
VALUES ('finance.margins','Budget et marges du projet',true);

CREATE FUNCTION p6one_finance_period.budget_project_allowed(p_org uuid,p_project uuid,p_action text)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_permission text:=CASE p_action WHEN 'view' THEN 'READ' WHEN 'create' THEN 'WRITE'
  WHEN 'edit' THEN 'WRITE' WHEN 'approve' THEN 'APPROVE' END;
BEGIN
 IF v_actor IS NULL OR v_permission IS NULL OR p_org IS NULL OR p_project IS NULL
    OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
    OR public.is_organization_member(p_org) IS NOT TRUE
    OR public.p6one_authorize(p_org,'finance','READ','tenant',NULL) IS NOT TRUE
    OR public.p6one_authorize(p_org,'finance',v_permission,'tenant',NULL) IS NOT TRUE
 THEN RETURN false; END IF;
 IF EXISTS (
   SELECT FROM public.canonical_access_grants d
   WHERE d.organization_id=p_org AND d.user_id=v_actor AND d.module_key='finance'
    AND d.effect='deny' AND d.permission_key IN ('READ',v_permission) AND d.revoked_at IS NULL
    AND d.starts_at<=statement_timestamp() AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
    AND ((d.scope_key='tenant' AND (d.scope_id IS NULL OR d.scope_id=p_org))
      OR (d.scope_key IN ('project','finance.margins') AND (d.scope_id IS NULL OR d.scope_id=p_project)))
 ) OR EXISTS (
   SELECT FROM public.platform_access_grants d
   WHERE d.organization_id=p_org AND d.module_key='finance' AND d.effect='deny' AND d.status='active'
    AND (d.user_id=v_actor OR d.employee_id=public.current_hr_employee_id(p_org))
    AND d.suspended_at IS NULL AND d.archived_at IS NULL AND d.starts_at<=statement_timestamp()
    AND (d.ends_at IS NULL OR d.ends_at>statement_timestamp())
    AND (coalesce(cardinality(d.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(d.submodule_keys) k WHERE lower(btrim(k))='finance.margins'))
    AND (coalesce(cardinality(d.action_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(d.action_keys) k WHERE lower(btrim(k)) IN ('view',p_action)))
 ) THEN RETURN false; END IF;

 IF p6one_finance_period.scope_allowed(p_org,'finance.margins',CASE WHEN p_action='approve' THEN 'view' ELSE p_action END) IS TRUE
    AND public.p6one_authorize(p_org,'finance',v_permission,'project',p_project) IS TRUE
 THEN RETURN true; END IF;

 RETURN public.p6one_authorize(p_org,'projects','READ','project',p_project) IS TRUE
  AND public.p6one_authorize(p_org,'finance',v_permission,'finance.margins',p_project) IS TRUE
  AND EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_org AND g.user_id=v_actor AND g.created_by<>v_actor
    AND g.module_key='finance' AND g.permission_key=v_permission AND g.scope_key='finance.margins'
    AND g.scope_id=p_project AND g.effect='allow' AND g.revoked_at IS NULL AND g.ends_at>statement_timestamp()
    AND g.starts_at<=statement_timestamp()
    AND p6one_admin_access_delegation.project_submodule_membership(p_org,g.id,v_actor,g.module_key,g.scope_key,p_project)
  );
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.budget_project_allowed(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE
 v_fn regprocedure;
 v_before text;
 v_after text;
 v_patch record;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
 ('p6one_admin_access_delegation.project_submodule_contracts()',
   $old$interval '2 hours','absences'))$old$,
   $new$interval '2 hours','absences'),
   ('finance.margins','finance','READ',NULL::uuid,NULL::uuid,interval '2 hours','finance.margins'),
   ('finance.margins','finance','WRITE',NULL::uuid,NULL::uuid,interval '2 hours','finance.margins'),
   ('finance.margins','finance','APPROVE',NULL::uuid,NULL::uuid,interval '2 hours','finance.margins'))$new$),
 ('p6one_admin_access_delegation.project_consumer_scopes()',
   $old$UNION ALL SELECT scope_key,true,true$old$,$new$UNION ALL SELECT DISTINCT scope_key,true,true$new$),
 ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',
   $old$(scoped.scope_key IS NOT NULL OR EXISTS ($old$,
   $new$((scoped.scope_key IS NOT NULL AND reviewed.scope_key<>'finance.margins') OR EXISTS ($new$),
 ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',
   $old$(NOT v_tenant_scope AND NOT v_project_submodule AND NOT v_business_scope AND NOT EXISTS ($old$,
   $new$(NOT v_tenant_scope AND (NOT v_project_submodule OR v_scope='finance.margins') AND NOT v_business_scope AND NOT EXISTS ($new$),
 ('p6one_finance_period.budget_history_actor(uuid,uuid)',
   $old$p6one_finance_period.scope_allowed(p_org,'finance.margins','view') IS NOT TRUE
 OR public.p6one_authorize(p_org,'finance','READ','project',p_project) IS NOT TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'view') IS NOT TRUE$new$),
 ('p6one_finance_period.read_budget_history(uuid,uuid)',
   $old$p6one_finance_period.scope_allowed(p_org,'finance.margins','create') IS TRUE
 AND public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'create')$new$),
 ('p6one_finance_period.read_budget_history(uuid,uuid)',
   $old$p6one_finance_period.scope_allowed(p_org,'finance.margins','edit') IS TRUE
 AND public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'edit')$new$),
 ('p6one_finance_period.read_budget_history(uuid,uuid)',
   $old$public.p6one_authorize(p_org,'finance','APPROVE','project',p_project) IS TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'approve')$new$),
 ('p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint)',
   $old$public.p6one_authorize(p_org,'finance','APPROVE','project',p_project) IS NOT TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'approve') IS NOT TRUE$new$),
 ('p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint)',
   $old$public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS NOT TRUE OR
   p6one_finance_period.scope_allowed(p_org,'finance.margins',CASE WHEN v_author IS NULL THEN 'create' ELSE 'edit' END) IS NOT TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,CASE WHEN v_author IS NULL THEN 'create' ELSE 'edit' END) IS NOT TRUE$new$)
 ) changes(signature,prior,next_body)
 LOOP
   v_fn:=v_patch.signature::regprocedure;
   v_before:=pg_get_functiondef(v_fn);
   v_after:=replace(v_before,v_patch.prior,v_patch.next_body);
   IF v_before=v_after THEN RAISE EXCEPTION 'FINANCE_BUDGET_AUTHORITY_UNEXPECTED_DEFINITION %',v_fn; END IF;
   EXECUTE v_after;
 END LOOP;
END
$patch$;
COMMIT;
