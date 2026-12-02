-- Local candidate only. No RPC, grant, role or policy is changed here.
-- Call from a protected billing command after its finance.billing action check.
-- Build arrays from validated payload references or canonical persisted lines.
BEGIN;

CREATE FUNCTION p6one_billing_drafts.finance_billing_objects_allowed(
 p_tenant uuid,p_permission text,p_client uuid,p_projects uuid[],p_orders uuid[])
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $guard$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=statement_timestamp();
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR p_client IS NULL
   OR p_permission IS NULL OR p_permission NOT IN ('READ','WRITE','APPROVE','EXPORT')
   OR p_projects IS NULL OR p_orders IS NULL
   OR cardinality(p_projects)>201 OR cardinality(p_orders)>200
   OR EXISTS (SELECT FROM unnest(p_projects) AS project(id) WHERE project.id IS NULL)
   OR EXISTS (SELECT FROM unnest(p_orders) AS order_doc(id) WHERE order_doc.id IS NULL)
   OR public.is_platform_superadmin() IS NOT FALSE
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR coalesce(public.current_organization_role(p_tenant),'') NOT IN ('tenant_owner','tenant_admin','manager','member')
 THEN RETURN false; END IF;
 BEGIN
   PERFORM p6one_session_read.require_active(true);
 EXCEPTION WHEN insufficient_privilege THEN RETURN false;
 END;

 -- The module grant gates the action separately. Object grants cannot expand
 -- a role, entitlement or an explicit tenant deny.
 IF public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance',p_permission) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'commerce','READ') IS NOT TRUE
   OR (cardinality(p_projects)>0 AND public.p6one_authorize(p_tenant,'projects','READ') IS NOT TRUE)
   OR NOT EXISTS (
     SELECT FROM public.external_organizations party
     WHERE party.organization_id=p_tenant AND party.id=p_client AND 'client'=ANY(party.roles)
       AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles)
   )
 THEN RETURN false; END IF;

 IF EXISTS (
   SELECT FROM unnest(p_projects) AS target(id)
   WHERE public.p6one_authorize(p_tenant,'projects','READ','project',target.id) IS NOT TRUE
     OR NOT EXISTS (
       SELECT FROM public.project_projects project
       WHERE project.organization_id=p_tenant AND project.id=target.id
         AND project.source_snapshot->>'third_party_id'=p_client::text)
 ) OR EXISTS (
   SELECT FROM unnest(p_orders) AS target(id)
   WHERE public.p6one_authorize(p_tenant,'commerce','READ','contract',target.id) IS NOT TRUE
     OR NOT EXISTS (
       SELECT FROM public.commercial_documents order_doc
       WHERE order_doc.organization_id=p_tenant AND order_doc.id=target.id
         AND order_doc.third_party_id=p_client AND order_doc.document_type='order')
 )
 THEN RETURN false; END IF;

 -- p6one_authorize alone accepts an allow with a null scope_id. The
 -- independent exact-match check makes such an allow insufficient here.
 -- The canonical decision still has final say, including wildcard denies.
 RETURN NOT EXISTS (
   SELECT FROM (
     SELECT 'client'::text AS kind,p_client AS id
     UNION SELECT 'project',target.id FROM unnest(p_projects) AS target(id)
     UNION SELECT 'contract',target.id FROM unnest(p_orders) AS target(id)
   ) object
   CROSS JOIN (SELECT DISTINCT key FROM unnest(ARRAY['READ',p_permission]) AS requested(key)) permission
   WHERE public.p6one_authorize(p_tenant,'finance',permission.key,object.kind,object.id) IS NOT TRUE
     OR NOT EXISTS (
       SELECT FROM public.canonical_access_grants grant_row
       WHERE grant_row.organization_id=p_tenant AND grant_row.user_id=v_actor
         AND grant_row.module_key='finance' AND grant_row.permission_key=permission.key
         AND grant_row.scope_key=object.kind AND grant_row.scope_id=object.id
         AND grant_row.effect='allow' AND grant_row.revoked_at IS NULL
         AND grant_row.starts_at<=v_now AND (grant_row.ends_at IS NULL OR grant_row.ends_at>v_now)
     )
 );
END
$guard$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[])
 FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
