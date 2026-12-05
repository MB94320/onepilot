-- Restore the preceding INSERT policy. Retain all reservations and files.
BEGIN;
DO $preflight$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_policies p WHERE p.schemaname='storage' AND p.tablename='objects'
     AND p.policyname='p6one_demo_ged_insert_only_bound' AND p.permissive='RESTRICTIVE'
     AND p.cmd='INSERT' AND p.roles=ARRAY['authenticated']::name[]
     AND md5(p.with_check)='fb567c9fb94c627e8bd7657060c0ce1b'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_STORAGE_INSERT_ROLLBACK_CONTRACT_CHANGED'; END IF;
END
$preflight$;

ALTER POLICY p6one_demo_ged_insert_only_bound ON storage.objects
 WITH CHECK (((bucket_id <> 'p6one-demo360-private'::text) OR ((owner_id = (( SELECT auth.uid() AS uid))::text) AND p6one_demo_ged.object_allowed(name, true))));

DO $verify$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_policies p WHERE p.schemaname='storage' AND p.tablename='objects'
     AND p.policyname='p6one_demo_ged_insert_only_bound' AND p.permissive='RESTRICTIVE'
     AND p.cmd='INSERT' AND p.roles=ARRAY['authenticated']::name[]
     AND md5(p.with_check)='c1e57801a1361a86778d784328c9e93a'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_STORAGE_INSERT_ROLLBACK_FAILED'; END IF;
END
$verify$;
COMMIT;
