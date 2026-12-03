-- Withdraw delegation provisioning first. Grants and audit are retained.
BEGIN;
SET LOCAL lock_timeout = '3s';
DROP FUNCTION public.p6_admin_audit_delegation_management(uuid,uuid[],uuid);
DROP FUNCTION p6one_admin_delegated_audit.management(uuid,uuid[],uuid);
DROP FUNCTION public.p6_admin_audit_delegation_capability(uuid);
DROP FUNCTION p6one_admin_delegated_audit.capability(uuid);
DROP FUNCTION public.p6_admin_audit_delegation(uuid,text,uuid,text,timestamptz);
DROP FUNCTION p6one_admin_delegated_audit.operate(uuid,text,uuid,text,timestamptz);
DROP FUNCTION public.p6_admin_delegated_audit(uuid,integer);
DROP FUNCTION p6one_admin_delegated_audit.read_page(uuid,integer);
DROP FUNCTION p6one_admin_delegated_audit.require_read(uuid);
DROP SCHEMA p6one_admin_delegated_audit;
DELETE FROM public.canonical_scope_registry s
WHERE s.scope_key='admin.audit' AND s.fr_label='Audit de l’administration de l’organisation' AND s.resource_bound
 AND NOT EXISTS (SELECT FROM public.canonical_access_grants WHERE scope_key=s.scope_key);
NOTIFY pgrst, 'reload schema';
COMMIT;
