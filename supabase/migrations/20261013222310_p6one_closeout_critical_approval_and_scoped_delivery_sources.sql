BEGIN;
-- Done records implementation, not the approved lifting of a critical reservation.
-- Existing authorization, private schema, owners and grants are unchanged.
CREATE OR REPLACE FUNCTION p6one_delivery.project_closeout_unresolved(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL AND a.priority='critical' AND a.status NOT IN ('cancelled','archived') AND NOT (
  a.status='closed' AND coalesce(a.closure_validated,false) AND a.closure_validated_by IS NOT NULL AND a.closure_validated_at IS NOT NULL AND a.closed_at IS NOT NULL AND coalesce(nullif(btrim(a.proof_reference),''),nullif(btrim(a.evidence_url),'')) IS NOT NULL))
 OR EXISTS(SELECT 1 FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.criticality='critical' AND r.conformity NOT IN ('compliant','not_applicable'))
 OR EXISTS(SELECT 1 FROM public.project_nonconformities n WHERE n.organization_id=p_tenant AND n.project_id=p_project AND n.archived_at IS NULL AND n.status NOT IN ('closed','completed','cancelled'))
 OR NOT EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions v WHERE v.organization_id=p_tenant AND v.project_id=p_project AND v.kind='RETEX' AND v.status='VALIDATED');
$$;

CREATE OR REPLACE FUNCTION p6one_delivery.action_project_source_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE source_type text;source_id uuid;model jsonb;valid boolean:=false;
BEGIN
 source_type:=coalesce(nullif(NEW.source_entity_type,''),nullif(NEW.origin_type,''),'manual');
 source_id:=coalesce(NEW.source_entity_id,NEW.origin_id);
 IF source_type NOT IN ('gate','review','requirement','project') OR source_id IS NULL THEN RETURN NEW;END IF;
 IF NEW.project_id IS NULL THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 -- This existing authorized projection scopes BOTH Project and deliverable controls to this project.
 model:=public.p6_project_requirement_detail(NEW.organization_id,NEW.project_id);
 IF source_type='project' THEN valid:=source_id=NEW.project_id;
 ELSIF source_type IN ('gate','review') THEN SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(model->'gates') item WHERE item->>'id'=source_id::text) INTO valid;
 ELSE SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(model->'requirements') item WHERE item->>'id'=source_id::text) INTO valid;END IF;
 IF NOT valid THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.status IN ('done','completed','closed') AND coalesce(nullif(btrim(NEW.proof_reference),''),nullif(btrim(NEW.evidence_url),'')) IS NULL THEN RAISE EXCEPTION 'QUALITY_ACTION_PROOF_REQUIRED';END IF;
 RETURN NEW;
END $$;
COMMIT;
