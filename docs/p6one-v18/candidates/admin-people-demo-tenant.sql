-- Independent DEMO candidate for the existing Administration Users route.
-- Requires founder-tenant-admin-authority.sql. No global account listing or
-- membership, subscription, session or administration command is installed.
BEGIN;

SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999
   OR pg_catalog.to_regprocedure('p6one_verified_tenant_admin.founder_role(uuid)') IS NULL
   OR pg_catalog.to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR pg_catalog.to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
   OR pg_catalog.to_regprocedure('public.p6_admin_people(text,uuid,integer)') IS NOT NULL
   OR NOT pg_catalog.has_table_privilege(current_user,'auth.users','SELECT')
   OR NOT pg_catalog.has_table_privilege(current_user,'auth.mfa_factors','SELECT')
   OR NOT pg_catalog.has_table_privilege(current_user,'public.canonical_audit_events','INSERT')
 THEN RAISE EXCEPTION 'ADMIN_PEOPLE_TENANT_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_demo_admin_people;
REVOKE ALL ON SCHEMA p6one_demo_admin_people FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_demo_admin_people TO authenticated;

CREATE FUNCTION p6one_demo_admin_people.read_tenant(p_scope text,p_tenant uuid,p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $people$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_role text;
 v_total bigint;
 v_rows jsonb;
BEGIN
 IF p_scope IS DISTINCT FROM 'tenant' OR p_tenant IS NULL
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset < 0 OR p_offset > 100000
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_session_read.require_active(false);

 IF public.is_platform_superadmin() IS TRUE THEN
   v_role := p6one_verified_tenant_admin.founder_role(p_tenant);
 ELSE
   v_role := public.current_organization_role(p_tenant);
   IF public.p6one_authorize(p_tenant,'admin','ADMIN','tenant',NULL) IS DISTINCT FROM true
   THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 WITH members AS MATERIALIZED (
   SELECT m.user_id,m.organization_id,m.role,m.status,m.starts_at,m.ends_at,m.suspended_at,m.revoked_at,o.name
   FROM public.organization_members m
   JOIN public.organizations o ON o.id=m.organization_id
   WHERE m.organization_id=p_tenant
 ), page AS (
   SELECT u.id,jsonb_build_object(
     'id',u.id,'user_id',u.id,'full_name',coalesce(nullif(p.full_name,''),'Non renseigné'),
     'email',coalesce(u.email,'Non renseigné'),'created_at',u.created_at,
     'organization',m.name,'organization_id',m.organization_id,'role',m.role,
     'status',CASE WHEN u.deleted_at IS NOT NULL THEN 'archived' WHEN u.banned_until>v_now THEN 'suspended'
       ELSE membership.state END,
     'auth_status',CASE WHEN u.deleted_at IS NOT NULL THEN 'archived' WHEN u.banned_until>v_now THEN 'suspended'
       WHEN u.email_confirmed_at IS NOT NULL OR u.phone_confirmed_at IS NOT NULL THEN 'active' ELSE 'invited' END,
     'membership_status',membership.state,'platform_status',NULL::text,
     'memberships',jsonb_build_array(jsonb_build_object(
       'organization_id',m.organization_id,'organization',m.name,'role',m.role,'status',m.status,
       'module_keys',NULL::jsonb,'starts_at',m.starts_at,'ends_at',m.ends_at)),
     'modules','Non renseigné','last_activity',NULL::timestamptz,
     'mfa',EXISTS(SELECT FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified')
   ) AS row
   FROM members m JOIN auth.users u ON u.id=m.user_id LEFT JOIN public.profiles p ON p.id=u.id
   CROSS JOIN LATERAL (
     SELECT CASE
       WHEN m.revoked_at IS NOT NULL OR m.status='revoked' THEN 'revoked'
       WHEN m.suspended_at IS NOT NULL OR m.status='suspended' THEN 'suspended'
       WHEN m.status='active' AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now) THEN 'active'
       ELSE 'pending' END AS state
   ) membership
   ORDER BY u.id LIMIT 50 OFFSET p_offset
 )
 SELECT (SELECT count(*) FROM members m JOIN auth.users u ON u.id=m.user_id),
        coalesce(jsonb_agg(page.row ORDER BY page.id),'[]'::jsonb)
 INTO v_total,v_rows FROM page;

 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,result,metadata)
 VALUES(v_actor,p_tenant,'admin.people.read','account','success',jsonb_build_object(
   'actor',v_actor,'authority_source',v_role,'active_context',p_tenant::text,'scope','tenant',
   'target_tenant',p_tenant,'offset',p_offset,'count',jsonb_array_length(v_rows)));

 RETURN jsonb_build_object('rows',v_rows,'total',v_total,'limit',50,'offset',p_offset);
END
$people$;
REVOKE ALL ON FUNCTION p6one_demo_admin_people.read_tenant(text,uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_demo_admin_people.read_tenant(text,uuid,integer) TO authenticated;

CREATE FUNCTION public.p6_admin_people(p_scope text,p_tenant uuid DEFAULT NULL,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER
SET search_path = pg_catalog
AS $route$
 SELECT p6one_demo_admin_people.read_tenant(p_scope,p_tenant,p_offset)
$route$;
REVOKE ALL ON FUNCTION public.p6_admin_people(text,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_people(text,uuid,integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
