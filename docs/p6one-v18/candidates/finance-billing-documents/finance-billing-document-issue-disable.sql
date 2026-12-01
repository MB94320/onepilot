-- Disable the newly exposed commands. Issued numbers and snapshots are
-- retained and the existing draft save still rejects edits to issued rows.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_document_issue_bl(uuid,uuid,integer),
  public.p6one_billing_document_bl_snapshot(uuid,uuid),
  p6one_billing_drafts.read_bl_snapshot(uuid,uuid),
  public.p6one_billing_document_bl_issue_state(uuid,uuid),
  p6one_billing_drafts.issue_bl(uuid,uuid,integer),
  p6one_billing_drafts.bl_issue_state(uuid,uuid) FROM authenticated;
COMMIT;
