BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
-- Close reservation, upload and pending review. Approved versions keep the canonical protected read path.
CREATE OR REPLACE FUNCTION p6one_hr_amendment_ged_private.authorized_run()
RETURNS TABLE(tenant_id uuid,employee_id uuid,contract_id uuid,version_id uuid,depositor uuid,reviewer uuid,expires_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $closed$
 SELECT NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::timestamptz WHERE false
$closed$;
NOTIFY pgrst,'reload schema';
COMMIT;
