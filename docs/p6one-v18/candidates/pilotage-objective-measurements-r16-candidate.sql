-- CANDIDATE ONLY. Apply inside a reviewed transaction on a verified synthetic database.
-- No deployment or existing-role authorization is implied.

DO $$
BEGIN
 IF EXISTS (
  SELECT 1 FROM public.pilotage_objective_measurements
  WHERE source_snapshot->>'kind'='pilotage_manual_v1'
 ) THEN
  RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_PROVENANCE_ALREADY_EXISTS';
 END IF;
 IF EXISTS (
  SELECT 1 FROM pg_class
  WHERE oid IN ('public.pilotage_objectives'::regclass,'public.project_projects'::regclass,
   'public.pilotage_objective_measurements'::regclass,'public.canonical_audit_events'::regclass)
  AND NOT relrowsecurity
 ) THEN
  RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_RLS_REQUIRED';
 END IF;
END;
$$;

CREATE ROLE p6_pilotage_measurement_writer NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA public, auth TO p6_pilotage_measurement_writer;
GRANT EXECUTE ON FUNCTION auth.uid(), public.p6one_authorize(uuid,text,text,text,uuid) TO p6_pilotage_measurement_writer;
GRANT SELECT ON public.pilotage_objectives, public.project_projects TO p6_pilotage_measurement_writer;
GRANT UPDATE(id) ON public.pilotage_objectives TO p6_pilotage_measurement_writer;
GRANT SELECT, INSERT ON public.pilotage_objective_measurements TO p6_pilotage_measurement_writer;
GRANT INSERT ON public.canonical_audit_events TO p6_pilotage_measurement_writer;

CREATE POLICY pilotage_r16_writer_objective_read ON public.pilotage_objectives FOR SELECT
 TO p6_pilotage_measurement_writer USING (
  auth.uid() IS NOT NULL AND public.p6one_authorize(organization_id,'pilotage','READ') IS TRUE
 );
CREATE POLICY pilotage_r16_writer_objective_lock ON public.pilotage_objectives FOR UPDATE
 TO p6_pilotage_measurement_writer USING (
  auth.uid() IS NOT NULL AND public.p6one_authorize(organization_id,'pilotage','WRITE') IS TRUE
 ) WITH CHECK (false);
CREATE POLICY pilotage_r16_writer_project_read ON public.project_projects FOR SELECT
 TO p6_pilotage_measurement_writer USING (
  auth.uid() IS NOT NULL AND public.p6one_authorize(organization_id,'projects','READ','project',id) IS TRUE
 );
CREATE POLICY pilotage_r16_writer_measurement_read ON public.pilotage_objective_measurements FOR SELECT
 TO p6_pilotage_measurement_writer USING (
  auth.uid() IS NOT NULL AND public.p6one_authorize(organization_id,'pilotage','READ') IS TRUE
 );
CREATE POLICY pilotage_r16_writer_measurement_insert ON public.pilotage_objective_measurements FOR INSERT
 TO p6_pilotage_measurement_writer WITH CHECK (
  auth.uid() IS NOT NULL AND public.p6one_authorize(organization_id,'pilotage','WRITE') IS TRUE
  AND source_snapshot->>'actor_user_id' = auth.uid()::text
 );
CREATE POLICY pilotage_r16_writer_audit_insert ON public.canonical_audit_events FOR INSERT
 TO p6_pilotage_measurement_writer WITH CHECK (
  actor_user_id = auth.uid() AND public.p6one_authorize(organization_id,'pilotage','WRITE') IS TRUE
  AND action_key = 'PILOTAGE_OBJECTIVE_MEASUREMENT_RECORD'
  AND target_type = 'pilotage_objective_measurement' AND result = 'success'
 );
CREATE POLICY pilotage_r16_protected_audit_action ON public.canonical_audit_events AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK (action_key <> 'PILOTAGE_OBJECTIVE_MEASUREMENT_RECORD');

REVOKE INSERT, UPDATE, DELETE ON public.pilotage_objective_measurements FROM authenticated;
DO $$
BEGIN
 IF has_table_privilege('authenticated','public.pilotage_objective_measurements','INSERT,UPDATE,DELETE,TRUNCATE')
  OR has_any_column_privilege('authenticated','public.pilotage_objective_measurements','INSERT,UPDATE') THEN
  RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_DIRECT_WRITE_REMAINS';
 END IF;
END;
$$;

CREATE FUNCTION public.p6_record_pilotage_objective_measurement(
 p_organization uuid, p_objective uuid, p_request uuid, p_date date, p_value numeric,
 p_confidence numeric, p_source_reference text, p_comment text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog SET row_security = on AS $$
DECLARE
 actor uuid := auth.uid();
 source_reference text := nullif(btrim(p_source_reference), '');
 note text := nullif(btrim(p_comment), '');
 objective public.pilotage_objectives%ROWTYPE;
 receipt public.pilotage_objective_measurements%ROWTYPE;
BEGIN
 IF actor IS NULL OR p_organization IS NULL
   OR public.p6one_authorize(p_organization,'pilotage','READ') IS NOT TRUE
   OR public.p6one_authorize(p_organization,'pilotage','WRITE') IS NOT TRUE THEN
  RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_objective IS NULL OR p_request IS NULL OR p_date IS NULL OR NOT isfinite(p_date)
   OR p_date > (statement_timestamp() AT TIME ZONE 'UTC')::date
   OR p_value IS NULL OR NOT (abs(p_value) < 100000000000000 AND p_value = round(p_value,4))
   OR p_confidence IS NULL OR NOT (p_confidence BETWEEN 0 AND 100 AND p_confidence = round(p_confidence,2))
   OR source_reference IS NULL OR length(source_reference)>200 OR length(note)>2000 THEN
  RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_INVALID' USING ERRCODE='22023';
 END IF;

 SELECT * INTO objective FROM public.pilotage_objectives
  WHERE organization_id=p_organization AND id=p_objective AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_OBJECTIVE_NOT_VISIBLE' USING ERRCODE='42501';
 END IF;
 IF objective.source_module IN ('projects','project','projets') THEN
  IF objective.source_entity_id IS NULL
   OR public.p6one_authorize(p_organization,'projects','READ','project',objective.source_entity_id) IS NOT TRUE
   OR NOT EXISTS (
    SELECT 1 FROM public.project_projects
    WHERE organization_id=p_organization AND id=objective.source_entity_id AND archived_at IS NULL
   ) THEN
   RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_OBJECTIVE_NOT_VISIBLE' USING ERRCODE='42501';
  END IF;
 END IF;

 INSERT INTO public.pilotage_objective_measurements
  (id, organization_id, objective_id, measured_on, measured_value, target_value, confidence_percent,
   source_module, source_snapshot, management_comment)
 VALUES
  (p_request, p_organization, p_objective, p_date, p_value, objective.target_value, p_confidence, 'pilotage',
   jsonb_build_object('kind','pilotage_manual_v1','actor_user_id',actor,'reference',source_reference,
    'unit',objective.unit,'objective_code',objective.code),note)
 ON CONFLICT DO NOTHING RETURNING * INTO receipt;

 IF FOUND THEN
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES (actor,p_organization,'PILOTAGE_OBJECTIVE_MEASUREMENT_RECORD','pilotage_objective_measurement',receipt.id,'success',
   jsonb_build_object('request_id',p_request,'objective_id',p_objective,'measured_on',p_date,'source_module','pilotage'));
 ELSE
  SELECT * INTO receipt FROM public.pilotage_objective_measurements
   WHERE organization_id=p_organization AND objective_id=p_objective AND id=p_request;
  IF NOT FOUND OR receipt.source_snapshot->>'kind' IS DISTINCT FROM 'pilotage_manual_v1'
   OR receipt.source_snapshot->>'actor_user_id' IS DISTINCT FROM actor::text
   OR receipt.source_snapshot->>'reference' IS DISTINCT FROM source_reference
   OR receipt.measured_on IS DISTINCT FROM p_date OR receipt.measured_value IS DISTINCT FROM p_value
   OR receipt.confidence_percent IS DISTINCT FROM p_confidence OR receipt.management_comment IS DISTINCT FROM note THEN
   RAISE EXCEPTION 'PILOTAGE_MEASUREMENT_CONFLICT' USING ERRCODE='23505';
  END IF;
 END IF;

 RETURN jsonb_build_object('id',receipt.id,'objectiveId',receipt.objective_id,'date',receipt.measured_on);
END;
$$;

ALTER FUNCTION public.p6_record_pilotage_objective_measurement(uuid,uuid,uuid,date,numeric,numeric,text,text)
 OWNER TO p6_pilotage_measurement_writer;
REVOKE ALL ON FUNCTION public.p6_record_pilotage_objective_measurement(uuid,uuid,uuid,date,numeric,numeric,text,text)
 FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.p6_record_pilotage_objective_measurement(uuid,uuid,uuid,date,numeric,numeric,text,text)
 TO authenticated;
