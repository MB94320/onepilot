-- Reserve the GED document reference with the existing canonical allocator.
BEGIN;
DO $patch$
DECLARE
 v_target regprocedure:=to_regprocedure('p6one_billing_drafts.prepare_bl_evidence_intake(uuid,text,uuid)');
 v_from text:=$old$'RECEPTION-'||p_reference||'-'||v_doc::text$old$;
 v_to text:=$new$p6one_delivery.next_number(p_tenant,'document')$new$;
BEGIN
 IF v_target IS NULL OR NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='d89e4c66afc5a882df82fe3866e3b285'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_CANONICAL_NUMBER_CONTRACT_CHANGED'; END IF;
 IF NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_delivery.next_number(uuid,text)')
     AND md5(prosrc)='d5bb60c2f2bf2aab1e17ee57ea496b82'
 ) OR NOT EXISTS (
   SELECT FROM pg_trigger t JOIN pg_proc f ON f.oid=t.tgfoid
   WHERE t.tgrelid='public.platform_document_catalog'::regclass
     AND t.tgname='zz_p6_canonical_document_reference' AND t.tgenabled IN ('O','A')
     AND md5(f.prosrc)='ec0efd99f8fae5ec705eeec1145352d9'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_CANONICAL_NUMBER_PREREQUISITES'; END IF;

 EXECUTE replace(pg_get_functiondef(v_target),v_from,v_to);
 IF NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=v_target AND md5(prosrc)='d3f9d85c59d13003f5d840c6dd87bf58'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_CANONICAL_NUMBER_PATCH_FAILED'; END IF;
END
$patch$;
COMMIT;
