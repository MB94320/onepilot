-- Local candidate: canonical masters only, no new grants, no parallel action tables.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_delivery.quality_record_governance()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $fn$
DECLARE
  r jsonb := to_jsonb(NEW); old_r jsonb := CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  tenant uuid := (r->>'organization_id')::uuid; project uuid := (r->>'project_id')::uuid;
  actor uuid := auth.uid(); approve boolean; src_type text; src_id uuid; parent_status text;
  d jsonb; tree jsonb; n jsonb; old_node jsonb; step text; parent_table text; valid_parent boolean;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'QUALITY_ANONYMOUS_DENIED' USING ERRCODE='42501'; END IF;
  IF NOT (public.p6one_authorize(tenant,'quality','WRITE') OR
    (project IS NOT NULL AND public.p6one_authorize(tenant,'projects','WRITE')) OR
    (TG_TABLE_NAME='project_risks' AND project IS NULL AND public.p6one_authorize(tenant,'commerce','WRITE')))
  THEN RAISE EXCEPTION 'QUALITY_WRITE_DENIED' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' AND (r->>'organization_id' IS DISTINCT FROM old_r->>'organization_id' OR r->>'project_id' IS DISTINCT FROM old_r->>'project_id')
  THEN RAISE EXCEPTION 'QUALITY_SCOPE_IMMUTABLE' USING ERRCODE='42501'; END IF;
  approve := public.p6one_authorize(tenant,'quality','APPROVE');
  IF r->>'owner_employee_id' IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.project_staffing_employee_overview e WHERE e.organization_id=tenant AND e.employee_id=(r->>'owner_employee_id')::uuid)
  THEN RAISE EXCEPTION 'QUALITY_OWNER_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

  IF TG_TABLE_NAME='project_risks' THEN
    IF (r->>'status'='accepted' OR r->>'response_strategy'='accept') THEN
      IF nullif(btrim(r->>'mitigation_plan'),'') IS NULL THEN RAISE EXCEPTION 'QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED'; END IF;
      IF (r->>'probability')::int * (r->>'impact')::int >= 8 AND NOT approve THEN RAISE EXCEPTION 'QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
    END IF;
    IF (r->>'residual_probability' IS NULL) <> (r->>'residual_impact' IS NULL) THEN RAISE EXCEPTION 'QUALITY_RESIDUAL_PAIR_REQUIRED'; END IF;
    IF r->>'response_strategy' IS NOT NULL AND (
      (r->>'risk_type'='opportunity' AND r->>'response_strategy' NOT IN ('exploit','enhance','share','accept')) OR
      (coalesce(r->>'risk_type','threat')='threat' AND r->>'response_strategy' NOT IN ('avoid','mitigate','transfer','share','accept')))
    THEN RAISE EXCEPTION 'QUALITY_STRATEGY_MISMATCH'; END IF;

  ELSIF TG_TABLE_NAME='project_actions' THEN
    src_type := coalesce(nullif(r->>'source_entity_type',''),nullif(r->>'origin_type',''),'manual');
    src_id := coalesce(nullif(r->>'source_entity_id',''),nullif(r->>'origin_id',''))::uuid;
    IF TG_OP='UPDATE' AND EXISTS (SELECT 1 FROM unnest(ARRAY['source_entity_type','source_entity_id','source_reference','origin_type','origin_id','origin_reference']) k WHERE r->k IS DISTINCT FROM old_r->k)
    THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_IMMUTABLE' USING ERRCODE='42501'; END IF;
    parent_table := CASE src_type WHEN 'risk' THEN 'project_risks' WHEN 'nonconformity' THEN 'project_nonconformities' WHEN 'audit' THEN 'project_audits' END;
    IF parent_table IS NOT NULL THEN
      -- Lock parent before action: NC closure and action reopening serialize on the NC.
      EXECUTE format('SELECT true,status FROM public.%I WHERE id=$1 AND organization_id=$2 AND project_id IS NOT DISTINCT FROM $3 FOR UPDATE',parent_table)
        INTO valid_parent,parent_status USING src_id,tenant,project;
      IF NOT coalesce(valid_parent,false) THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
      IF src_type='nonconformity' AND parent_status IN ('closed','completed') AND r IS DISTINCT FROM old_r THEN RAISE EXCEPTION 'QUALITY_REOPEN_NC_FIRST'; END IF;
    END IF;
    IF src_type IN ('risk','nonconformity','audit','capa') AND r->>'status' IN ('done','completed','closed') AND
      coalesce(nullif(btrim(r->>'proof_reference'),''),nullif(btrim(r->>'evidence_url'),'')) IS NULL
    THEN RAISE EXCEPTION 'QUALITY_ACTION_PROOF_REQUIRED'; END IF;
    IF r->>'effectiveness_status' IN ('effective','ineffective') AND r->>'effectiveness_status' IS DISTINCT FROM old_r->>'effectiveness_status' AND NOT approve
    THEN RAISE EXCEPTION 'QUALITY_EFFECTIVENESS_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
    IF r->>'status'='closed' OR coalesce((r->>'closure_validated')::boolean,false) THEN
      IF NOT approve THEN RAISE EXCEPTION 'QUALITY_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
      IF src_type='nonconformity' AND coalesce(r->>'action_category',r->>'action_type') IN ('corrective','recurrence_prevention') AND
        (r->>'effectiveness_status' IS DISTINCT FROM 'effective' OR r->>'effectiveness_review_date' IS NULL OR nullif(btrim(r->>'actual_result'),'') IS NULL)
      THEN RAISE EXCEPTION 'QUALITY_EFFECTIVENESS_REQUIRED'; END IF;
      NEW.closure_validated := true; NEW.closure_validated_by := actor; NEW.closure_validated_at := statement_timestamp(); NEW.closed_at := current_date;
    ELSIF TG_OP='UPDATE' AND old_r->>'status'='closed' THEN
      IF NOT approve THEN RAISE EXCEPTION 'QUALITY_REOPEN_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
      NEW.closure_validated := false; NEW.closure_validated_by := NULL; NEW.closure_validated_at := NULL; NEW.closed_at := NULL;
    END IF;

  ELSIF TG_TABLE_NAME='project_nonconformities' THEN
    IF NOT public.p6_feature_authorized(tenant,'quality.capa','WRITE') THEN RAISE EXCEPTION 'QUALITY_CAPA_DENIED' USING ERRCODE='42501'; END IF;
    d := r->'eight_d'; tree := r->'five_whys';
    IF d->>'version'='1' THEN
      IF jsonb_typeof(d->'team') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'team')>30 OR jsonb_typeof(d->'steps') IS DISTINCT FROM 'object'
      THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
      FOREACH step IN ARRAY ARRAY['d1','d2','d3','d4','d5','d6','d7','d8'] LOOP
        IF d->'steps'->step->>'status' NOT IN ('not_started','in_progress','completed') OR d->'steps'->step->>'status' IS NULL OR
          (d->'steps'->step->>'status'='completed' AND nullif(btrim(d->'steps'->step->>'summary'),'') IS NULL)
        THEN RAISE EXCEPTION 'QUALITY_INVALID_8D'; END IF;
      END LOOP;
      FOR n IN SELECT value FROM jsonb_array_elements(d->'team') LOOP
        IF n->>'role' NOT IN ('leader','member','expert','verifier') OR n->>'employeeId' IS NULL OR NOT EXISTS (SELECT 1 FROM public.project_staffing_employee_overview e WHERE e.organization_id=tenant AND e.employee_id=(n->>'employeeId')::uuid)
        THEN RAISE EXCEPTION 'QUALITY_TEAM_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
      END LOOP;
      IF nullif(d->'effectiveness'->>'verifierId','') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.project_staffing_employee_overview e WHERE e.organization_id=tenant AND e.employee_id=(d->'effectiveness'->>'verifierId')::uuid)
      THEN RAISE EXCEPTION 'QUALITY_TEAM_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
      IF d->'effectiveness'->>'effective' IN ('true','false') AND d->'effectiveness' IS DISTINCT FROM old_r->'eight_d'->'effectiveness' AND NOT approve
      THEN RAISE EXCEPTION 'QUALITY_EFFECTIVENESS_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
    END IF;
    IF tree->>'version'='1' THEN
      IF jsonb_typeof(tree->'nodes') IS DISTINCT FROM 'array' OR jsonb_array_length(tree->'nodes')>100 THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(tree->'nodes') x GROUP BY x->>'id' HAVING count(*)>1) THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
      FOR n IN SELECT value FROM jsonb_array_elements(tree->'nodes') LOOP
        IF n->>'id' IS NULL OR nullif(btrim(n->>'cause'),'') IS NULL OR n->>'nature' NOT IN ('occurrence','escape') OR n->>'category' NOT IN ('method','people','machine','material','environment','measurement','other') OR n->>'validated' NOT IN ('true','false') THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
        IF n->>'parentId' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(tree->'nodes') x WHERE x->>'id'=n->>'parentId') THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
        IF EXISTS (WITH RECURSIVE ancestors(id,parent,path,cycle) AS (
          SELECT n->>'id',n->>'parentId',ARRAY[n->>'id'],false UNION ALL
          SELECT x->>'id',x->>'parentId',a.path||(x->>'id'),x->>'id'=ANY(a.path) FROM ancestors a JOIN jsonb_array_elements(tree->'nodes') x ON x->>'id'=a.parent WHERE NOT a.cycle
        ) SELECT 1 FROM ancestors WHERE cycle) THEN RAISE EXCEPTION 'QUALITY_INVALID_CAUSE_TREE'; END IF;
        IF n->>'validated'='true' THEN
          IF nullif(btrim(n->>'evidence'),'') IS NULL THEN RAISE EXCEPTION 'QUALITY_CAUSE_PROOF_REQUIRED'; END IF;
          SELECT value INTO old_node FROM jsonb_array_elements(CASE WHEN jsonb_typeof(old_r->'five_whys'->'nodes')='array' THEN old_r->'five_whys'->'nodes' ELSE '[]'::jsonb END) WHERE value->>'id'=n->>'id';
          IF n IS DISTINCT FROM old_node AND NOT approve THEN RAISE EXCEPTION 'QUALITY_CAUSE_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
        END IF;
      END LOOP;
    END IF;
    IF r->>'status' IN ('closed','completed') THEN
      IF NOT approve THEN RAISE EXCEPTION 'QUALITY_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
      IF d->>'version' IS DISTINCT FROM '1' OR tree->>'version' IS DISTINCT FROM '1' OR
        EXISTS (SELECT 1 FROM unnest(ARRAY['d1','d2','d3','d4','d5','d6','d7','d8']) k WHERE d->'steps'->k->>'status' IS DISTINCT FROM 'completed') OR
        NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d->'team') m WHERE m->>'role'='leader') OR
        NOT EXISTS (SELECT 1 FROM jsonb_array_elements(tree->'nodes') c WHERE c->>'validated'='true') OR
        d->'effectiveness'->>'effective' IS DISTINCT FROM 'true' OR
        nullif(btrim(d->'effectiveness'->>'expected'),'') IS NULL OR nullif(btrim(d->'effectiveness'->>'criterion'),'') IS NULL OR
        nullif(btrim(d->'effectiveness'->>'result'),'') IS NULL OR nullif(d->'effectiveness'->>'reviewDate','') IS NULL OR nullif(d->'effectiveness'->>'verifierId','') IS NULL OR
        nullif(btrim(d->'steps'->'d6'->>'evidence'),'') IS NULL OR nullif(btrim(d->>'capitalization'),'') IS NULL
      THEN RAISE EXCEPTION 'QUALITY_NC_CLOSURE_INCOMPLETE'; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.project_actions a WHERE a.organization_id=tenant AND a.project_id IS NOT DISTINCT FROM project AND a.archived_at IS NULL AND
        ((a.source_entity_type='nonconformity' AND a.source_entity_id=NEW.id) OR (a.origin_type='nonconformity' AND a.origin_id=NEW.id)) AND coalesce(a.action_category,a.action_type) IN ('corrective','recurrence_prevention')) OR
        EXISTS (SELECT 1 FROM public.project_actions a WHERE a.organization_id=tenant AND a.project_id IS NOT DISTINCT FROM project AND a.archived_at IS NULL AND
          ((a.source_entity_type='nonconformity' AND a.source_entity_id=NEW.id) OR (a.origin_type='nonconformity' AND a.origin_id=NEW.id)) AND coalesce(a.action_category,a.action_type) IN ('corrective','recurrence_prevention') AND
          (a.status NOT IN ('done','completed','closed') OR a.effectiveness_status IS DISTINCT FROM 'effective' OR coalesce(nullif(btrim(a.proof_reference),''),nullif(btrim(a.evidence_url),'')) IS NULL))
      THEN RAISE EXCEPTION 'QUALITY_NC_CLOSURE_INCOMPLETE'; END IF;
      NEW.closed_at := current_date;
    ELSIF TG_OP='UPDATE' AND old_r->>'status' IN ('closed','completed') THEN
      IF NOT approve THEN RAISE EXCEPTION 'QUALITY_REOPEN_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
      NEW.closed_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;$fn$;
REVOKE ALL ON FUNCTION p6one_delivery.quality_record_governance() FROM PUBLIC;
CREATE TRIGGER p6_quality_record_governance BEFORE INSERT OR UPDATE ON public.project_risks FOR EACH ROW EXECUTE FUNCTION p6one_delivery.quality_record_governance();
CREATE TRIGGER p6_quality_record_governance BEFORE INSERT OR UPDATE ON public.project_nonconformities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.quality_record_governance();
CREATE TRIGGER p6_quality_record_governance BEFORE INSERT OR UPDATE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.quality_record_governance();
NOTIFY pgrst,'reload schema';
COMMIT;
