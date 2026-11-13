BEGIN;
CREATE FUNCTION p6one_delivery.action_project_source_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE source_type text;source_id uuid;model jsonb;valid boolean:=false;
BEGIN
 source_type:=coalesce(nullif(NEW.source_entity_type,''),nullif(NEW.origin_type,''),'manual');
 source_id:=coalesce(NEW.source_entity_id,NEW.origin_id);
 -- Historical narrative-only origins remain intact. New governed links must be real.
 IF source_type NOT IN ('gate','review','requirement','project') OR source_id IS NULL THEN RETURN NEW;END IF;
 IF NEW.project_id IS NULL THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 model:=public.p6_project_requirement_detail(NEW.organization_id,NEW.project_id);
 IF source_type='project' THEN valid:=source_id=NEW.project_id;
 ELSIF source_type IN ('gate','review') THEN SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(model->'gates') item WHERE item->>'id'=source_id::text AND item->>'target_type'='project' AND item->>'target_id'=NEW.project_id::text) INTO valid;
 ELSE SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(model->'requirements') item WHERE item->>'id'=source_id::text) INTO valid;END IF;
 IF NOT valid THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.status IN ('done','completed','closed') AND coalesce(nullif(btrim(NEW.proof_reference),''),nullif(btrim(NEW.evidence_url),'')) IS NULL THEN RAISE EXCEPTION 'QUALITY_ACTION_PROOF_REQUIRED';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.action_project_source_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER p6_quality_project_action_source BEFORE INSERT OR UPDATE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.action_project_source_guard();
COMMIT;
