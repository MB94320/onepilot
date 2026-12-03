-- Scoped metadata projection for the existing platform feature catalog.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_feature_catalog') IS NOT NULL
    OR to_regprocedure('public.p6_admin_feature_catalog()') IS NOT NULL
    OR to_regprocedure('public.is_platform_superadmin()') IS NULL
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
    OR (SELECT count(*) FROM pg_attribute
         WHERE attrelid=to_regclass('p6one_commercial.feature_catalog') AND attnum>0 AND NOT attisdropped
           AND attname IN ('feature_key','category','fr_label','description','entitlement_key','availability','display_order','scope_note'))<>8
    OR NOT has_table_privilege(current_user,'p6one_commercial.feature_catalog','SELECT')
    OR NOT has_table_privilege(current_user,'public.canonical_entitlement_registry','SELECT')
    OR NOT has_table_privilege(current_user,'public.canonical_module_registry','SELECT')
 THEN RAISE EXCEPTION 'ADMIN_FEATURE_CATALOG_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_feature_catalog;
REVOKE ALL ON SCHEMA p6one_admin_feature_catalog FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_feature_catalog TO authenticated;

CREATE FUNCTION p6one_admin_feature_catalog.read_catalog()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE v_rows jsonb;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF public.is_platform_superadmin() IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_session_read.require_active(true) IS NULL
 THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY f.display_order,f.feature_key),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT a.feature_key,a.category,a.fr_label,a.description,a.entitlement_key,a.availability,
     a.display_order,a.scope_note,m.module_key,m.fr_label AS module_label,m.active AS module_active
   FROM p6one_commercial.feature_catalog a
   LEFT JOIN public.canonical_entitlement_registry e ON e.entitlement_key=a.entitlement_key
   LEFT JOIN public.canonical_module_registry m ON m.module_key=e.module_key
   ORDER BY a.display_order,a.feature_key LIMIT 501
 ) f;
 IF jsonb_array_length(v_rows)>500
 THEN RAISE EXCEPTION 'SOURCE_OF_TRUTH_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('scope','platform','rows',v_rows);
END
$read$;

CREATE FUNCTION public.p6_admin_feature_catalog()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_feature_catalog.read_catalog()
$wrapper$;

REVOKE ALL ON FUNCTION p6one_admin_feature_catalog.read_catalog(),public.p6_admin_feature_catalog()
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_feature_catalog.read_catalog(),public.p6_admin_feature_catalog() TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
