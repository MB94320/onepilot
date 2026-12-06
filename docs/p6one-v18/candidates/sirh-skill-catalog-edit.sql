BEGIN;

-- The catalogue for this tenant already has the compatibility and HR audit
-- triggers. Refuse installation if the established boundary has changed.
DO $preflight$
BEGIN
 IF to_regprocedure('public.p6one_hr_edit_skill_catalog(uuid,uuid,timestamptz,jsonb)') IS NOT NULL
 OR md5(pg_get_functiondef('public.p6one_authorize(uuid,text,text,text,uuid)'::regprocedure)) <> 'fd7779f18c12eb6aa5670c906b2da2f3'
 OR md5(pg_get_functiondef('p6one_session_read.require_active(boolean)'::regprocedure)) <> 'd6688b70b55cd90fec3c09608a46d52b'
 OR md5(pg_get_functiondef('public.p6one_hr_skill_catalog_integrity()'::regprocedure)) <> '7b3993a9e6f680ee88e8e3c7e0a15836'
 OR md5(pg_get_functiondef('public.p6one_hr_skill_catalog_audit_compat()'::regprocedure)) <> 'bacbbbc078c4e4577d8e3c5192151d08'
 OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.hr_skill_catalog'::regclass AND relrowsecurity)
 OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='public.hr_skill_catalog'::regclass AND polcmd IN ('*','w','d'))
 OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.hr_skill_catalog'::regclass
   AND tgname='rh_skill_catalog_integrity_update'
   AND tgfoid='public.p6one_hr_skill_catalog_integrity()'::regprocedure AND tgenabled IN ('O','A'))
 OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.hr_skill_catalog'::regclass
   AND tgname='rh_skill_catalog_audit_compat_update'
   AND tgfoid='public.p6one_hr_skill_catalog_audit_compat()'::regprocedure AND tgenabled IN ('O','A')) THEN
   RAISE EXCEPTION 'RH_SKILL_CATALOG_EDIT_PRECONDITION_CHANGED';
 END IF;
END
$preflight$;

CREATE FUNCTION public.p6one_hr_edit_skill_catalog(
 p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off
AS $function$
DECLARE
 v_before public.hr_skill_catalog%ROWTYPE;
 v_input public.hr_skill_catalog%ROWTYPE;
 v_id uuid;
 v_editable constant text[]:=ARRAY[
   'name','description','criticality','is_active','chapter_code','subchapter_code',
   'family','category','level_expectations','level_evidence'
 ];
BEGIN
 IF p_organization_id IS DISTINCT FROM 'd3600000-0000-4000-8002-000000000000'::uuid
  OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_CATALOG_EDIT_DENIED';
 END IF;
 IF p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources','WRITE','tenant',NULL) IS NOT TRUE THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_CATALOG_EDIT_DENIED';
 END IF;
 IF p_id IS NULL OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_STALE'; END IF;
 IF jsonb_typeof(p_values) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_EDIT_FIELDS_INVALID'; END IF;
 IF NOT (p_values ?& v_editable) OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT (k=ANY(v_editable)))
  OR jsonb_typeof(p_values->'is_active') IS DISTINCT FROM 'boolean'
  OR jsonb_typeof(p_values->'name') IS DISTINCT FROM 'string'
  OR jsonb_typeof(p_values->'criticality') IS DISTINCT FROM 'string'
  OR p_values->>'criticality' NOT IN ('standard','important','critical') THEN
   RAISE EXCEPTION 'RH_SKILL_CATALOG_EDIT_FIELDS_INVALID';
 END IF;
 SELECT * INTO v_before FROM public.hr_skill_catalog
 WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
 IF NOT FOUND OR v_before.updated_at IS DISTINCT FROM p_expected_updated_at THEN
   RAISE EXCEPTION 'RH_SKILL_CATALOG_STALE';
 END IF;
 v_input:=jsonb_populate_record(NULL::public.hr_skill_catalog,p_values);
 UPDATE public.hr_skill_catalog SET
   name=v_input.name,
   description=v_input.description,
   criticality=v_input.criticality,
   is_active=v_input.is_active,
   chapter_code=v_input.chapter_code,
   subchapter_code=v_input.subchapter_code,
   family=v_input.family,
   category=v_input.category,
   level_expectations=v_input.level_expectations,
   level_evidence=v_input.level_evidence
 WHERE id=p_id AND organization_id=p_organization_id
 RETURNING id INTO STRICT v_id;
 RETURN v_id;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_edit_skill_catalog(uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_edit_skill_catalog(uuid,uuid,timestamptz,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
