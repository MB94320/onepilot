-- Restore the prior intake code generation. Existing documents, versions and counters remain intact.
BEGIN;
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_billing_drafts.prepare_bl_evidence_intake(uuid,text,uuid)');
 v_from text:=$old$p6one_delivery.next_number(p_tenant,'document')$old$;
 v_to text:=$new$'RECEPTION-'||p_reference||'-'||v_doc::text$new$;
BEGIN
 IF v_target IS NULL OR NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='d3f9d85c59d13003f5d840c6dd87bf58'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_CANONICAL_NUMBER_CONTRACT_CHANGED'; END IF;

 EXECUTE replace(pg_get_functiondef(v_target),v_from,v_to);
 IF NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='d89e4c66afc5a882df82fe3866e3b285'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_CANONICAL_NUMBER_PATCH_FAILED'; END IF;
END
$patch$;
COMMIT;
