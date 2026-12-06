-- Finance decision and cash attestation use the authorized tenant capabilities.
-- The two actors keep their existing business roles, identity and GED guards.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF md5(pg_get_functiondef('p6one_admin_access_delegation.tenant_submodule_contracts()'::regprocedure)) IS DISTINCT FROM '6e444262f70c6b6833d70ca98db5752d'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)'::regprocedure)) IS DISTINCT FROM 'd1d633e41596e0303c6490250473ee09'
 OR md5(pg_get_functiondef('p6one_finance_expense.allowed(uuid,text)'::regprocedure)) IS DISTINCT FROM '0552be20fee0ec78c56fdc6c6b50ef6a'
 OR md5(pg_get_functiondef('p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)'::regprocedure)) IS DISTINCT FROM 'a4fbffc4efd5afe4533428a321bd4d50'
 OR md5(pg_get_functiondef('public.p6one_finance_expense_workflow_list(uuid,date,uuid)'::regprocedure)) IS DISTINCT FROM '57252b75cc8661e61e61b800ef0e3009'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)'::regprocedure)) IS DISTINCT FROM '9c4e30ed318ab7e3d03f43ce285827bf'
 OR md5(pg_get_functiondef('public.p6one_finance_treasury_reimbursements(uuid,date,date)'::regprocedure)) IS DISTINCT FROM '0c4c1f5838bf2b09c7d4bb1432cc03f4'
 OR EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.cash' AND NOT resource_bound)
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_SETTLEMENT_AUTHORITY_DEPENDENCIES_CHANGED'; END IF;
END
$preflight$;

INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound)
VALUES ('finance.cash','Trésorerie',true)
ON CONFLICT(scope_key) DO NOTHING;

CREATE FUNCTION p6one_finance_expense.treasury_scope_allowed(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $scope$
 SELECT CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN
    public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL) IS TRUE
  ELSE
    public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',p_tenant) IS TRUE
    AND p6one_admin_access_delegation.exact_authority(p_tenant,'finance','WRITE','finance.cash',p_tenant)='exact_delegation'
 END
$scope$;
REVOKE ALL ON FUNCTION p6one_finance_expense.treasury_scope_allowed(uuid) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE v_fn regprocedure; v_before text; v_after text; v_patch record;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
 ('p6one_admin_access_delegation.tenant_submodule_contracts()',
   $old$('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user']),$old$,
   $new$('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user']),
   ('finance.expenses','finance','VALIDATE','finance.expenses',interval '2 hours',ARRAY['manager']),
   ('finance.cash','finance','WRITE','finance.cash',interval '2 hours',ARRAY['manager','member','user']),$new$),
 ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',
   $old$    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document'))$old$,
   $new$    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('finance','VALIDATE','finance.expenses'))$new$),
 ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',
   $old$OR (v_tenant_scope AND p_module='finance' AND p_permission='WRITE' AND p_scope IN ('finance.expenses','finance.operating_statement')) END$old$,
   $new$OR (v_tenant_scope AND p_module='finance' AND (
                (p_permission='WRITE' AND p_scope IN ('finance.expenses','finance.operating_statement','finance.cash'))
             OR (p_permission='VALIDATE' AND p_scope='finance.expenses'))) END$new$),
 ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',
   $old$ v_options jsonb;$old$,$new$ v_options jsonb;
 v_recipient_eligible boolean:=false;$new$),
 ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',
   $old$ IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_actor_end$old$,
   $new$ IF NOT FOUND THEN CONTINUE; END IF;
 v_recipient_eligible:=true;
 SELECT m.ends_at INTO v_actor_end$new$),
 ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',
   $old$ END LOOP;
 RETURN jsonb_build_object('organization_id'$old$,
   $new$ END LOOP;
 IF NOT v_recipient_eligible THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('organization_id'$new$),
 ('p6one_finance_expense.allowed(uuid,text)',
   $old$CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN NULL::uuid ELSE p_tenant END) IS TRUE;$old$,
   $new$CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN NULL::uuid ELSE p_tenant END) IS TRUE
   AND (p_action<>'VALIDATE' OR p6one_verified_tenant_admin.active_platform_principal() OR
     p6one_admin_access_delegation.exact_authority(p_tenant,'finance','VALIDATE','finance.expenses',p_tenant)='exact_delegation');$new$),
 ('p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)',
   $old$public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)$old$,
   $new$p6one_finance_expense.treasury_scope_allowed(p_tenant)$new$),
 ('public.p6one_finance_expense_workflow_list(uuid,date,uuid)',
   $old$public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)$old$,
   $new$p6one_finance_expense.treasury_scope_allowed(p_tenant)$new$),
 ('public.p6one_finance_treasury_reimbursements(uuid,date,date)',
   $old$public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)$old$,
   $new$p6one_finance_expense.treasury_scope_allowed(p_tenant)$new$)
 ) changes(signature,prior,next_body)
 LOOP
   v_fn:=v_patch.signature::regprocedure;
   v_before:=pg_get_functiondef(v_fn);
   IF (length(v_before)-length(replace(v_before,v_patch.prior,'')))<>length(v_patch.prior)
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_SETTLEMENT_AUTHORITY_UNEXPECTED_DEFINITION %',v_fn; END IF;
   v_after:=replace(v_before,v_patch.prior,v_patch.next_body);
   EXECUTE v_after;
 END LOOP;
END
$patch$;
COMMIT;
