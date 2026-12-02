-- Preserve official references, immutable snapshots and allocations.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_document_issue_bdf(uuid,uuid,integer,jsonb),
  p6one_billing_drafts.issue_bdf(uuid,uuid,integer,jsonb),
  public.p6one_billing_document_bdf_issue_state(uuid,uuid),
  p6one_billing_drafts.bdf_issue_state(uuid,uuid),
  public.p6one_billing_document_bdf_snapshot(uuid,uuid),
  p6one_billing_drafts.read_bdf_snapshot(uuid,uuid) FROM authenticated;
COMMIT;
