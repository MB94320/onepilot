BEGIN;
DO $delta$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_demo_ged.object_allowed(text,boolean)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_anchor text:=$anchor$  bound_reference := 'storage://p6one-demo360-private/'||p_name;$anchor$;
 v_branch text:=$branch$
  IF cardinality(parts)=4 AND parts[4]='finance-source-evidence.pdf' THEN
    RETURN p6one_finance_closure.source_evidence_slot(tenant,NULL,p_name,
      CASE WHEN p_write THEN 'deposit' ELSE 'download' END,auth.uid()::text);
  END IF;$branch$;
BEGIN
 IF to_regprocedure('p6one_finance_closure.source_evidence_slot(uuid,uuid,text,text,text)') IS NULL
 OR md5(v_source) IS DISTINCT FROM 'd0bed1d9948df731d772f8fb38d4708d'
 OR length(v_source)-length(replace(v_source,v_anchor,''))<>length(v_anchor)
 THEN RAISE EXCEPTION 'FINANCE_SOURCE_EVIDENCE_STORAGE_PREDECESSOR'; END IF;
 EXECUTE replace(v_source,v_anchor,v_anchor||v_branch);
END
$delta$;
COMMIT;
