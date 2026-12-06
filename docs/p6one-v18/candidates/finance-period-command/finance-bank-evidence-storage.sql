BEGIN;
DO $delta$
DECLARE
 v_target regprocedure:='p6one_demo_ged.object_allowed(text,boolean)'::regprocedure;
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_anchor text:=$anchor$  bound_reference := 'storage://p6one-demo360-private/'||p_name;$anchor$;
 v_branch text:=$branch$
  IF cardinality(parts)=4 AND parts[4]='bank-attestation.pdf' THEN
    DECLARE
      bank_verdict boolean:=p6one_finance_period.bank_evidence_storage(tenant,document,parts[3]::uuid,p_name,p_write);
    BEGIN
      IF bank_verdict IS NOT NULL THEN RETURN bank_verdict; END IF;
    END;
  END IF;$branch$;
BEGIN
 IF to_regprocedure('p6one_finance_period.bank_evidence_storage(uuid,uuid,uuid,text,boolean)') IS NULL
 OR md5(v_source)<>'dc433a1694a1ba2d77c30d3325e4c98c'
 OR length(v_source)-length(replace(v_source,v_anchor,''))<>length(v_anchor)
 THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_STORAGE_PREDECESSOR'; END IF;
 EXECUTE replace(v_source,v_anchor,v_anchor||v_branch);
END
$delta$;
COMMIT;
