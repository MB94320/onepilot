-- Preserve immutable attestations and allocations while disabling this lot.
BEGIN;
REVOKE EXECUTE ON FUNCTION
 public.p6one_billing_document_attest_bl_acceptance(uuid,text,uuid,uuid,date,text),
 p6one_billing_drafts.attest_bl_acceptance(uuid,text,uuid,uuid,date,text),
 public.p6one_billing_document_bl_availability(uuid,text),
 p6one_billing_drafts.bl_availability(uuid,text),
 public.p6one_billing_document_bl_acceptance_proofs(uuid,text),
 p6one_billing_drafts.list_bl_acceptance_proofs(uuid,text)
 FROM authenticated;
COMMIT;
