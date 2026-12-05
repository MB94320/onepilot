BEGIN;
LOCK TABLE p6one_finance_expense.line_evidence IN SHARE ROW EXCLUSIVE MODE;
DO $delta$
DECLARE
 v_target regprocedure:='p6one_demo_ged.object_allowed(text,boolean)'::regprocedure;
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_branch text:=$branch$
  -- Expense receipts use the canonical GED path with receipt-specific authority.
  IF cardinality(parts)=4 AND parts[4]='expense-supporting.pdf' THEN
    DECLARE
      expense_verdict boolean:=p6one_finance_expense.line_evidence_storage_verdict(p_name,p_write);
    BEGIN
      IF expense_verdict IS NOT NULL THEN RETURN expense_verdict; END IF;
    END;
  END IF;$branch$;
 v_previous text:=replace(v_source,v_branch,'');
BEGIN
 IF EXISTS (SELECT FROM p6one_finance_expense.line_evidence)
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_STORAGE_ROLLBACK_REQUIRES_CONFIDENTIALITY'; END IF;
 IF length(v_source)-length(v_previous)<>length(v_branch)
 OR md5(v_previous)<>'d42d8d724cbbed2686747649e4763fce'
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_STORAGE_PREDECESSOR'; END IF;
 EXECUTE v_previous;
END
$delta$;
COMMIT;
