BEGIN;
DO $delta$
DECLARE
 v_target regprocedure:='p6one_demo_ged.object_allowed(text,boolean)'::regprocedure;
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_anchor text:=$anchor$  bound_reference := 'storage://p6one-demo360-private/'||p_name;$anchor$;
 v_branch text:=$branch$
  -- Expense receipts use the canonical GED path with receipt-specific authority.
  IF cardinality(parts)=4 AND parts[4]='expense-supporting.pdf' THEN
    DECLARE
      expense_verdict boolean:=p6one_finance_expense.line_evidence_storage_verdict(p_name,p_write);
    BEGIN
      IF expense_verdict IS NOT NULL THEN RETURN expense_verdict; END IF;
    END;
  END IF;$branch$;
BEGIN
 IF to_regprocedure('p6one_finance_expense.line_evidence_storage_verdict(text,boolean)') IS NULL
 OR md5(v_source)<>'d42d8d724cbbed2686747649e4763fce'
 OR length(v_source)-length(replace(v_source,v_anchor,''))<>length(v_anchor)
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_STORAGE_PREDECESSOR'; END IF;
 EXECUTE replace(v_source,v_anchor,v_anchor||v_branch);
END
$delta$;
COMMIT;
