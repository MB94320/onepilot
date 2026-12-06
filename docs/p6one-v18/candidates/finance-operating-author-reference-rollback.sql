-- Restore the preceding preparation rule and preserve all statements and audit rows.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $delta$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_proof_before text:=$a$  IF p6one_finance_closure.operating_statement_document(p_tenant,p_month,v_currency,v_document,v_version) IS NOT TRUE
   AND p6one_finance_closure.operating_author_reference_allowed(p_tenant,p_month,v_currency,v_document,v_version) IS NOT TRUE$a$;
 v_proof_after text:=$a$  IF NOT p6one_finance_closure.operating_statement_document(p_tenant,p_month,v_currency,v_document,v_version)$a$;
 v_draft_before text:=$a$  AND (p6one_finance_closure.operating_statement_visible(v_latest)
   OR (v_can_prepare AND p6one_finance_closure.operating_own_draft_visible(v_latest)))
 THEN v_draft:=$a$;
 v_draft_after text:=$a$  AND p6one_finance_closure.operating_statement_visible(v_latest)
 THEN v_draft:=$a$;
 v_changed text;
BEGIN
 IF v_source IS NULL
 OR length(v_source)-length(replace(v_source,v_proof_before,''))<>length(v_proof_before)
 OR length(v_source)-length(replace(v_source,v_draft_before,''))<>length(v_draft_before)
 THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHOR_PROOF_ANCHORS'; END IF;
 v_changed:=replace(replace(v_source,v_proof_before,v_proof_after),v_draft_before,v_draft_after);
 IF md5(v_changed) IS DISTINCT FROM 'c2ba1104b19579b88927616ad69f8ab3'
 OR md5(replace(pg_get_functiondef(to_regprocedure('p6one_finance_closure.operating_statement_visible(p6one_finance_closure.operating_statements)')),chr(13),'')) IS DISTINCT FROM '620c1da27fa6d0bb8ddc8396f3abbb44'
 OR md5(replace(pg_get_functiondef(to_regprocedure('p6one_finance_closure.operating_statement_document(uuid,date,text,uuid,uuid)')),chr(13),'')) IS DISTINCT FROM 'b4f0b66109c6742f9aff5b790820a774'
 THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHOR_PROOF_PREDECESSOR'; END IF;
 EXECUTE v_changed;
END
$delta$;
DROP FUNCTION p6one_finance_closure.operating_own_draft_visible(p6one_finance_closure.operating_statements);
DROP FUNCTION p6one_finance_closure.operating_author_reference_allowed(uuid,date,text,uuid,uuid);
COMMIT;
