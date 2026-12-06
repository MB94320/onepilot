-- Retain all archives and replace only the recovery rule for empty reservations.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $migration$
DECLARE
 v_before text:=pg_get_functiondef('p6one_finance_closure.report_archive(uuid,text,date,integer,text,text,text)'::regprocedure);
 v_after text:=replace(v_before,$old$
 ELSIF a.file_etag IS DISTINCT FROM p_etag THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_BYTES_CHANGED' USING ERRCODE='PT409';$old$,$new$
 ELSIF a.file_etag IS DISTINCT FROM p_etag THEN
  -- The same uploader can retry after an expired reservation that never stored a file.
  IF p_operation<>'reserve' OR a.uploader IS DISTINCT FROM auth.uid() OR a.expires_at>clock_timestamp()
     OR EXISTS(SELECT FROM storage.objects o WHERE o.bucket_id='p6one-demo360-private' AND o.name=a.object_path)
  THEN RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_BYTES_CHANGED' USING ERRCODE='PT409'; END IF;
  UPDATE p6one_finance_closure.report_archives SET file_etag=p_etag,expires_at=clock_timestamp()+interval '15 minutes'
  WHERE document_id=a.document_id RETURNING * INTO a;$new$);
BEGIN
 IF v_after=v_before OR md5(v_before)<>'06a8d1caeb3d345984ec6a5f488a24c6' THEN
  RAISE EXCEPTION 'FINANCE_REVIEW_ARCHIVE_RETRY_PRECONDITION';
 END IF;
 EXECUTE v_after;
END
$migration$;
COMMIT;
