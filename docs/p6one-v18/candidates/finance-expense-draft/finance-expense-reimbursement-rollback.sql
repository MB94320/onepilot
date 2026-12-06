BEGIN;
-- Restore the Finance-only projections; retained payments, audit and uniqueness are immutable.
DO $workflow_rollback$
DECLARE
 v_workflow text:=pg_get_functiondef('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)'::regprocedure);
 v_register text:=pg_get_functiondef('public.p6one_finance_expense_workflow_list(uuid,date,uuid)'::regprocedure);
BEGIN
 v_workflow:=replace(v_workflow,$after00$OR (v_finance AND v_report.status IN ('manager_approved','finance_approved','rejected','paid')) OR v_treasury))$after00$,$before00$OR (v_finance AND v_report.status IN ('manager_approved','finance_approved','rejected','paid'))))$before00$);
 v_workflow:=replace(v_workflow,$after01$ v_treasury:=v_report.status IN ('finance_approved','paid')
   AND p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,
    v_owner.id,v_owner.user_id,v_owner.manager_employee_id,v_report.manager_approved_by);
 IF (p_action IN ('submit','resume_correction')$after01$,$before01$ IF (p_action IN ('submit','resume_correction')$before01$);
 v_workflow:=replace(v_workflow,$after02$ v_finance boolean;
 v_treasury boolean;$after02$,$before02$ v_finance boolean;$before02$);
 v_register:=replace(v_register,$after10$e.manager_employee_id,r.manager_approved_by))
       OR (v_has_treasury_read AND r.status IN ('finance_approved','paid') AND e.is_active
           AND p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,e.id,e.user_id,
               e.manager_employee_id,r.manager_approved_by)))
     AND p6one_finance_expense.project_visible$after10$,$before10$e.manager_employee_id,r.manager_approved_by)))
     AND p6one_finance_expense.project_visible$before10$);
 v_register:=replace(v_register,$after11$WHEN v_has_manager_read AND e.manager_employee_id=v_employee THEN 'team'
       WHEN v_has_finance_read THEN 'finance' ELSE 'treasury' END AS responsibility$after11$,$before11$WHEN v_has_manager_read AND e.manager_employee_id=v_employee THEN 'team' ELSE 'finance' END AS responsibility$before11$);
 v_register:=replace(v_register,$after12$ v_has_treasury_read:=p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE
    AND public.p6one_authorize(p_tenant,'finance','WRITE','tenant',NULL)
    AND public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)
    AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL);
 IF NOT (v_has_own_read OR v_has_manager_read OR v_has_finance_read OR v_has_treasury_read)$after12$,$before12$ IF NOT (v_has_own_read OR v_has_manager_read OR v_has_finance_read)$before12$);
 v_register:=replace(v_register,$after13$ v_has_finance_read boolean;
 v_has_treasury_read boolean;$after13$,$before13$ v_has_finance_read boolean;$before13$);
 IF md5(v_workflow)<>'ea5000f5f307b3184663d025ef63ae67' OR md5(v_register)<>'852e1a45c172a9ed861ef3dd0f410003'
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_REGISTER_ROLLBACK_MISMATCH'; END IF;
 EXECUTE v_workflow;
 EXECUTE v_register;
END
$workflow_rollback$;
DROP FUNCTION public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz);
DROP FUNCTION p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid);
COMMIT;
