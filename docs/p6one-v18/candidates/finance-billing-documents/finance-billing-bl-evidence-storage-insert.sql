-- Supabase combines restrictive INSERT policies with AND. Preserve the
-- existing GED route and allow only the same exact reservation path already
-- required by the two BL intake policies.
BEGIN;
DO $preflight$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity
 ) OR NOT EXISTS (
   SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_billing_drafts.bl_evidence_intake_object(text,text,text,text)')
     AND md5(prosrc)='b01c48105eec52e32d8e2e88f4fb04bb'
 ) OR EXISTS (
   SELECT FROM (VALUES
     ('p6one_demo_ged_insert_only_bound','RESTRICTIVE','c1e57801a1361a86778d784328c9e93a'),
     ('p6one_bl_evidence_intake_exact_insert','RESTRICTIVE','0822162b116390d263916d9a12891803'),
     ('p6one_bl_evidence_intake_insert','PERMISSIVE','58e9eae4f6cff9c4e2a7ec2730d11c89'),
     ('p6one_demo_ged_authenticated_insert','PERMISSIVE','209b858228a1bd393aeceee1cd3d6bb8')
   ) expected(name,kind,predicate)
   WHERE NOT EXISTS (
     SELECT FROM pg_policies p WHERE p.schemaname='storage' AND p.tablename='objects'
       AND p.policyname=expected.name AND p.permissive=expected.kind AND p.cmd='INSERT'
       AND p.roles=ARRAY['authenticated']::name[] AND md5(p.with_check)=expected.predicate
   )
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_STORAGE_INSERT_CONTRACT_CHANGED'; END IF;
END
$preflight$;

ALTER POLICY p6one_demo_ged_insert_only_bound ON storage.objects
 WITH CHECK (((bucket_id <> 'p6one-demo360-private'::text) OR ((owner_id = (( SELECT auth.uid() AS uid))::text) AND (p6one_demo_ged.object_allowed(name, true) OR p6one_billing_drafts.bl_evidence_intake_object(bucket_id, name, owner_id, 'insert'::text)))));

DO $verify$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_policies p WHERE p.schemaname='storage' AND p.tablename='objects'
     AND p.policyname='p6one_demo_ged_insert_only_bound' AND p.permissive='RESTRICTIVE'
     AND p.cmd='INSERT' AND p.roles=ARRAY['authenticated']::name[]
     AND md5(p.with_check)='fb567c9fb94c627e8bd7657060c0ce1b'
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_STORAGE_INSERT_PATCH_FAILED'; END IF;
END
$verify$;
COMMIT;
