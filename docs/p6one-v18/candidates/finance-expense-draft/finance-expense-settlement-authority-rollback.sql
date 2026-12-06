BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants WHERE module_key='finance'
   AND (scope_key,permission_key) IN (('finance.cash','WRITE'),('finance.expenses','VALIDATE'))
   AND effect='allow' AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>statement_timestamp()))
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_REVOKE_SETTLEMENT_DELEGATIONS_FIRST'; END IF;
END
$guard$;
DO $patch$
DECLARE v_fn regprocedure; v_before text; v_after text; v_patch record;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
 ('public.p6one_finance_treasury_reimbursements(uuid,date,date)',
   $old$public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)$old$,
   $new$p6one_finance_expense.treasury_scope_allowed(p_tenant)$new$),
 ('public.p6one_finance_expense_workflow_list(uuid,date,uuid)',
   $old$public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)$old$,
   $new$p6one_finance_expense.treasury_scope_allowed(p_tenant)$new$),
 ('p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)',
   $old$public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)$old$,
   $new$p6one_finance_expense.treasury_scope_allowed(p_tenant)$new$),
 ('p6one_finance_expense.allowed(uuid,text)',
   $old$CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN NULL::uuid ELSE p_tenant END) IS TRUE;$old$,
   $new$CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN NULL::uuid ELSE p_tenant END) IS TRUE
   AND (p_action<>'VALIDATE' OR p6one_verified_tenant_admin.active_platform_principal() OR
     p6one_admin_access_delegation.exact_authority(p_tenant,'finance','VALIDATE','finance.expenses',p_tenant)='exact_delegation');$new$),
 ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',
   $old$ END LOOP;
 RETURN jsonb_build_object('organization_id'$old$,
   $new$ END LOOP;
 IF NOT v_recipient_eligible THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('organization_id'$new$),
 ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',
   $old$ IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT m.ends_at INTO v_actor_end$old$,
   $new$ IF NOT FOUND THEN CONTINUE; END IF;
 v_recipient_eligible:=true;
 SELECT m.ends_at INTO v_actor_end$new$),
 ('p6one_admin_access_delegation.tenant_submodule_offer(uuid,uuid,text,uuid)',
   $old$ v_options jsonb;$old$,$new$ v_options jsonb;
 v_recipient_eligible boolean:=false;$new$),
 ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',
   $old$OR (v_tenant_scope AND p_module='finance' AND p_permission='WRITE' AND p_scope IN ('finance.expenses','finance.operating_statement')) END$old$,
   $new$OR (v_tenant_scope AND p_module='finance' AND (
                (p_permission='WRITE' AND p_scope IN ('finance.expenses','finance.operating_statement','finance.cash'))
             OR (p_permission='VALIDATE' AND p_scope='finance.expenses'))) END$new$),
 ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',
   $old$    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document'))$old$,
   $new$    OR (p_permission NOT IN ('READ','WRITE','APPROVE')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('documents','EXPORT','document')
       AND (p_module,p_permission,p_scope) IS DISTINCT FROM ('finance','VALIDATE','finance.expenses'))$new$),
 ('p6one_admin_access_delegation.tenant_submodule_contracts()',
   $old$('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user']),$old$,
   $new$('finance.expenses','finance','WRITE','finance.expenses',interval '2 hours',ARRAY['manager','member','user']),
   ('finance.expenses','finance','VALIDATE','finance.expenses',interval '2 hours',ARRAY['manager']),
   ('finance.cash','finance','WRITE','finance.cash',interval '2 hours',ARRAY['manager','member','user']),$new$)
 ) changes(signature,prior,next_body)
 LOOP
   v_fn:=v_patch.signature::regprocedure;
   v_before:=pg_get_functiondef(v_fn);
   IF (length(v_before)-length(replace(v_before,v_patch.next_body,'')))<>length(v_patch.next_body)
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_SETTLEMENT_AUTHORITY_UNEXPECTED_DEFINITION %',v_fn; END IF;
   v_after:=replace(v_before,v_patch.next_body,v_patch.prior);
   EXECUTE v_after;
 END LOOP;
END
$patch$;
DROP FUNCTION p6one_finance_expense.treasury_scope_allowed(uuid);
-- Preserve scope references in the audit history.
DELETE FROM public.canonical_scope_registry registry WHERE registry.scope_key='finance.cash'
 AND registry.fr_label='Trésorerie'
 AND NOT EXISTS(SELECT FROM public.canonical_access_grants WHERE scope_key=registry.scope_key);
COMMIT;
