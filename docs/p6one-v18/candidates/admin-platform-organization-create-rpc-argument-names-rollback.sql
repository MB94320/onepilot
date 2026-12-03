-- Restore the original positional-only wrapper and keep all organization data.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
DECLARE
 v_public oid := to_regprocedure('public.p6_admin_create_organization(uuid,text,text,uuid,text)');
 v_inner oid := to_regprocedure('p6one_admin_organization_create.create_company(uuid,text,text,uuid,text)');
BEGIN
 IF current_user<>'postgres' OR NOT EXISTS (
   SELECT FROM pg_proc p WHERE p.oid=v_public AND p.proowner='postgres'::regrole
     AND p.proargnames IS NOT DISTINCT FROM ARRAY['p_organization','p_name','p_slug','p_owner','p_reason']::text[]
     AND p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}'
     AND p.prolang=(SELECT oid FROM pg_language WHERE lanname='sql')
     AND p.prokind='f' AND NOT p.prosecdef AND p.provolatile='v' AND p.proparallel='u'
     AND NOT p.proisstrict AND NOT p.proleakproof AND NOT p.proretset
     AND p.proconfig=ARRAY['search_path=pg_catalog'] AND p.prorettype='jsonb'::regtype
     AND p.pronargdefaults=0 AND p.proallargtypes IS NULL
     AND md5(p.prosrc)='182d3b06505a0e4628e6e3d947f1576c'

 ) OR NOT EXISTS (
   SELECT FROM pg_proc p WHERE p.oid=v_inner AND p.proowner='postgres'::regrole AND p.prosecdef
     AND p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}'
     AND md5(pg_get_functiondef(p.oid))='2de62653ac4a2c8b0d6bd985cbd0a3e9'
 ) THEN RAISE EXCEPTION 'ADMIN_ORGANIZATION_RPC_BASELINE_MISMATCH'; END IF;
 IF obj_description(v_public,'pg_proc') IS NOT NULL
 OR EXISTS (SELECT FROM pg_depend d WHERE (d.refclassid='pg_proc'::regclass AND d.refobjid=v_public)
             OR (d.classid='pg_proc'::regclass AND d.objid=v_public AND d.refclassid='pg_extension'::regclass))
 OR EXISTS (SELECT FROM pg_seclabel s WHERE s.classoid='pg_proc'::regclass AND s.objoid=v_public)
 THEN RAISE EXCEPTION 'ADMIN_ORGANIZATION_RPC_ROLLBACK_DEPENDENT'; END IF;
END
$preflight$;

-- PostgreSQL preserves existing names when OR REPLACE omits them.
DROP FUNCTION public.p6_admin_create_organization(uuid,text,text,uuid,text) RESTRICT;
CREATE FUNCTION public.p6_admin_create_organization(uuid,text,text,uuid,text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $rpc$
 SELECT p6one_admin_organization_create.create_company($1,$2,$3,$4,$5)
$rpc$;

REVOKE ALL ON FUNCTION public.p6_admin_create_organization(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_create_organization(uuid,text,text,uuid,text) TO authenticated;

DO $verify$
BEGIN
 IF NOT EXISTS (
  SELECT FROM pg_proc p WHERE p.oid='public.p6_admin_create_organization(uuid,text,text,uuid,text)'::regprocedure
    AND p.proargnames IS NOT DISTINCT FROM NULL
    AND p.proowner='postgres'::regrole AND NOT p.prosecdef AND p.proconfig=ARRAY['search_path=pg_catalog']
    AND p.proacl::text='{postgres=X/postgres,authenticated=X/postgres}'
    AND md5(p.prosrc)='182d3b06505a0e4628e6e3d947f1576c'
 ) THEN RAISE EXCEPTION 'ADMIN_ORGANIZATION_RPC_ARGUMENT_PATCH_MISMATCH'; END IF;
END
$verify$;

NOTIFY pgrst,'reload schema';
COMMIT;
