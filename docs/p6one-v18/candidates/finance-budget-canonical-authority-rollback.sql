BEGIN;
SET LOCAL lock_timeout='3s';
-- Revoke active budget delegations through the SaaS before rollback.
DO $guard$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants WHERE module_key='finance' AND scope_key='finance.margins'
   AND effect='allow' AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>statement_timestamp()))
 THEN RAISE EXCEPTION 'FINANCE_BUDGET_REVOKE_ACTIVE_DELEGATIONS_FIRST'; END IF;
END
$guard$;
DO $patch$
DECLARE
 v_fn regprocedure;
 v_before text;
 v_after text;
 v_patch record;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
 ('p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint)',
   $old$public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS NOT TRUE OR
   p6one_finance_period.scope_allowed(p_org,'finance.margins',CASE WHEN v_author IS NULL THEN 'create' ELSE 'edit' END) IS NOT TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,CASE WHEN v_author IS NULL THEN 'create' ELSE 'edit' END) IS NOT TRUE$new$),
 ('p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint)',
   $old$public.p6one_authorize(p_org,'finance','APPROVE','project',p_project) IS NOT TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'approve') IS NOT TRUE$new$),
 ('p6one_finance_period.read_budget_history(uuid,uuid)',
   $old$public.p6one_authorize(p_org,'finance','APPROVE','project',p_project) IS TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'approve')$new$),
 ('p6one_finance_period.read_budget_history(uuid,uuid)',
   $old$p6one_finance_period.scope_allowed(p_org,'finance.margins','edit') IS TRUE
 AND public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'edit')$new$),
 ('p6one_finance_period.read_budget_history(uuid,uuid)',
   $old$p6one_finance_period.scope_allowed(p_org,'finance.margins','create') IS TRUE
 AND public.p6one_authorize(p_org,'finance','WRITE','project',p_project) IS TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'create')$new$),
 ('p6one_finance_period.budget_history_actor(uuid,uuid)',
   $old$p6one_finance_period.scope_allowed(p_org,'finance.margins','view') IS NOT TRUE
 OR public.p6one_authorize(p_org,'finance','READ','project',p_project) IS NOT TRUE$old$,
   $new$p6one_finance_period.budget_project_allowed(p_org,p_project,'view') IS NOT TRUE$new$),
 ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',
   $old$(NOT v_tenant_scope AND NOT v_project_submodule AND NOT v_business_scope AND NOT EXISTS ($old$,
   $new$(NOT v_tenant_scope AND (NOT v_project_submodule OR v_scope='finance.margins') AND NOT v_business_scope AND NOT EXISTS ($new$),
 ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',
   $old$(scoped.scope_key IS NOT NULL OR EXISTS ($old$,
   $new$((scoped.scope_key IS NOT NULL AND reviewed.scope_key<>'finance.margins') OR EXISTS ($new$),
 ('p6one_admin_access_delegation.project_consumer_scopes()',
   $old$UNION ALL SELECT scope_key,true,true$old$,$new$UNION ALL SELECT DISTINCT scope_key,true,true$new$),
 ('p6one_admin_access_delegation.project_submodule_contracts()',
   $old$interval '2 hours','absences'))$old$,
   $new$interval '2 hours','absences'),
   ('finance.margins','finance','READ',NULL::uuid,NULL::uuid,interval '2 hours','finance.margins'),
   ('finance.margins','finance','WRITE',NULL::uuid,NULL::uuid,interval '2 hours','finance.margins'),
   ('finance.margins','finance','APPROVE',NULL::uuid,NULL::uuid,interval '2 hours','finance.margins'))$new$)
 ) changes(signature,prior,next_body)
 LOOP
   v_fn:=v_patch.signature::regprocedure;
   v_before:=pg_get_functiondef(v_fn);
   v_after:=replace(v_before,v_patch.next_body,v_patch.prior);
   IF v_before=v_after THEN RAISE EXCEPTION 'FINANCE_BUDGET_AUTHORITY_UNEXPECTED_DEFINITION %',v_fn; END IF;
   EXECUTE v_after;
 END LOOP;
END
$patch$;
DROP FUNCTION p6one_finance_period.budget_project_allowed(uuid,uuid,text);
-- Keep the scope while an audit or delegation references it. The restored
-- catalogue disables issuance and the restored budget guard ignores it.
DELETE FROM public.canonical_scope_registry registry WHERE registry.scope_key='finance.margins'
 AND NOT EXISTS(SELECT FROM public.canonical_access_grants WHERE scope_key=registry.scope_key);
COMMIT;
