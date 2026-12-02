-- Disable the consumer bindings before removing these read contracts.
BEGIN;
DROP FUNCTION public.p6one_demo_founder_tenant_decision(uuid,text,text,text,text,uuid);
DROP FUNCTION public.p6one_demo_founder_tenant_context(uuid);
DROP FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_decision(uuid,text,text,text,text,uuid);
DROP FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_context(uuid);
DROP FUNCTION p6one_verified_tenant_admin.demo_founder_read_allowed(uuid,text,text,text,text,uuid);
DROP FUNCTION p6one_verified_tenant_admin.demo_founder_subject_role(uuid);
COMMIT;
