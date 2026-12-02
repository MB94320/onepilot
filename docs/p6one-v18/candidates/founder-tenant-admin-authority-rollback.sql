BEGIN;
DROP FUNCTION IF EXISTS public.p6_admin_verified_tenant_role(uuid);
DROP FUNCTION IF EXISTS p6one_verified_tenant_admin.founder_role(uuid);
DROP SCHEMA IF EXISTS p6one_verified_tenant_admin;
COMMIT;
