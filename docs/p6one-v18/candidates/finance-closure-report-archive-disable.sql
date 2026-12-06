-- Disable archive creation and upload while preserving immutable versions, audit and readers.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_finance_closure_report_archive(uuid,text,date,integer,text,text,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_finance_closure.report_archive(uuid,text,date,integer,text,text,text) FROM authenticated;
ALTER POLICY finance_review_report_storage_exact ON storage.objects WITH CHECK
 (bucket_id<>'p6one-demo360-private' OR name NOT LIKE '%/finance-closure-review.pdf');
COMMIT;
