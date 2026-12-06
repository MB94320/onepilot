-- Restore the prior read requirement while retaining all receipts and audit history.
BEGIN;
DO $delta$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_before text:=$before$   AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||o.name
   AND v.metadata#>>'{bankEvidence,author}'=o.owner_id
   AND v.metadata#>>'{bankEvidence,reviewAction}'='approve'
   AND v.metadata#>>'{bankEvidence,reviewer}'=a.actor_user_id::text
   AND v.metadata#>>'{bankEvidence,auditId}'=a.id::text
   AND v.metadata#>>'{bankEvidence,objectId}'=o.id::text
   AND v.metadata#>'{bankEvidence,uploadedAt}'=a.metadata->'uploadedAt'
   AND v.metadata#>'{bankEvidence,reviewCommand}'=a.metadata->'commandId'
   AND v.metadata#>'{bankEvidence,synthetic}'=a.metadata->'synthetic'
   AND a.metadata->>'documentId'=d.id::text$before$;
 v_after text:=$after$   AND p6one_demo_ged.object_allowed(o.name,false) IS TRUE$after$;
BEGIN
 IF v_source IS NULL OR length(v_source)-length(replace(v_source,v_before,''))<>length(v_before)
  OR md5(replace(v_source,v_before,v_after))<>'6a6f6ec8101a9dde4cd890de0c367700'
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_APPROVED_PROOF_PREDECESSOR'; END IF;
 EXECUTE replace(v_source,v_before,v_after);
END
$delta$;
COMMIT;
