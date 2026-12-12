-- Preserve the existing catalogue policies, relationship trigger and audit ledger.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $reference_preflight$
BEGIN
 IF to_regprocedure('public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb)') IS NOT NULL
  OR to_regprocedure('public.p6one_hr_function_description_capability(uuid)') IS NOT NULL
  OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
  OR NOT EXISTS (SELECT FROM pg_class WHERE oid='public.hr_functions'::regclass AND relrowsecurity)
  OR EXISTS (SELECT FROM pg_policy WHERE polrelid='public.hr_functions'::regclass AND polcmd IN ('w','*'))
  OR NOT EXISTS (
   SELECT FROM pg_trigger WHERE tgrelid='public.hr_functions'::regclass AND tgname='rh_reference_integrity_update'
    AND tgfoid='public.p6one_hr_reference_integrity()'::regprocedure AND tgtype=19 AND tgenabled IN ('O','A')
    AND position('d3600000-0000-4000-8002-000000000000' IN pg_get_triggerdef(oid))>0
  ) OR NOT EXISTS (
   SELECT FROM pg_trigger WHERE tgrelid='public.hr_functions'::regclass AND tgname='rh_reference_audit_update'
    AND tgfoid='public.p6one_hr_reference_audit()'::regprocedure AND tgtype=17 AND tgenabled IN ('O','A')
    AND position('d3600000-0000-4000-8002-000000000000' IN pg_get_triggerdef(oid))>0
  ) OR EXISTS (
   SELECT FROM (VALUES
    ('public.p6one_hr_reference_integrity()','45cef2f700934076afb253cc5bfa2be6'),
    ('public.p6one_hr_reference_audit()','4f7f92e68e0af669ad27a04a96b25d99')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(btrim(replace(f.prosrc,E'\r\n',E'\n'),E'\n')) IS DISTINCT FROM expected.body_hash
  ) THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_BOUNDARY_CHANGED';
 END IF;
END
$reference_preflight$;

CREATE FUNCTION public.p6one_hr_function_description_capability(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $capability$
DECLARE
 v_actor uuid:=auth.uid();
BEGIN
 IF p_tenant IS DISTINCT FROM 'd3600000-0000-4000-8002-000000000000'::uuid THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('scope','description','can_write',NOT (
 v_actor IS NULL
    OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
    OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
    OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS NOT TRUE
    OR NOT EXISTS (
     SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=v_actor
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
    )
 ));
END
$capability$;
ALTER FUNCTION public.p6one_hr_function_description_capability(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_function_description_capability(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_function_description_capability(uuid) TO authenticated;

CREATE FUNCTION public.p6one_hr_save_function_description(
 p_tenant uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $function$
DECLARE
 v_reference public.hr_functions%ROWTYPE;
 v_name text;
 v_description text;
 v_changed boolean;
BEGIN
 IF (public.p6one_hr_function_description_capability(p_tenant)->>'can_write')::boolean IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_expected_updated_at IS NULL OR NOT isfinite(p_expected_updated_at)
    OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR p_values='{}'::jsonb
 THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_INVALID' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT FROM jsonb_object_keys(p_values) key WHERE key NOT IN ('name','description'))
    OR (p_values ? 'name' AND (jsonb_typeof(p_values->'name') IS DISTINCT FROM 'string'
         OR nullif(btrim(p_values->>'name'),'') IS NULL OR length(p_values->>'name')>4000))
    OR (p_values ? 'description' AND (jsonb_typeof(p_values->'description') NOT IN ('string','null')
         OR length(p_values->>'description')>4000))
 THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_INVALID' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_reference FROM public.hr_functions
 WHERE organization_id=p_tenant AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_DENIED' USING ERRCODE='42501'; END IF;
 IF v_reference.updated_at IS DISTINCT FROM p_expected_updated_at
 THEN RAISE EXCEPTION 'RH_FUNCTION_DESCRIPTION_STALE' USING ERRCODE='40001'; END IF;

 v_name:=CASE WHEN p_values ? 'name' THEN btrim(p_values->>'name') ELSE v_reference.name END;
 v_description:=CASE WHEN p_values ? 'description' THEN nullif(btrim(p_values->>'description'),'') ELSE v_reference.description END;
 v_changed:=ROW(v_reference.name,v_reference.description) IS DISTINCT FROM ROW(v_name,v_description);
 IF v_changed THEN
  UPDATE public.hr_functions SET name=v_name,description=v_description
  WHERE organization_id=p_tenant AND id=p_id RETURNING * INTO STRICT v_reference;
 END IF;
 RETURN jsonb_build_object('id',p_id,'organization_id',p_tenant,'name',v_reference.name,
  'description',v_reference.description,'updated_at',v_reference.updated_at,'changed',v_changed);
END
$function$;
ALTER FUNCTION public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
