BEGIN;
DO $rollback$
BEGIN
 IF EXISTS (
   SELECT FROM pg_catalog.pg_proc p
   WHERE p.oid = pg_catalog.to_regprocedure('public.p6_admin_people(text,uuid,integer)')
     AND btrim(p.prosrc, chr(10)||chr(13)||chr(9)||' ') IS DISTINCT FROM
         'SELECT p6one_demo_admin_people.read_tenant(p_scope,p_tenant,p_offset)'
 )
 THEN RAISE EXCEPTION 'ADMIN_PEOPLE_TENANT_ROLLBACK_DRIFT'; END IF;
END
$rollback$;
DROP FUNCTION IF EXISTS public.p6_admin_people(text,uuid,integer);
DROP FUNCTION IF EXISTS p6one_demo_admin_people.read_tenant(text,uuid,integer);
DROP SCHEMA IF EXISTS p6one_demo_admin_people;
NOTIFY pgrst, 'reload schema';
COMMIT;
