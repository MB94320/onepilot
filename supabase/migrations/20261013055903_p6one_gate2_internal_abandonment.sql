-- Only the pre-contract construction-of-offer branch. No cancellation of won business.
BEGIN;
CREATE OR REPLACE FUNCTION p6one_delivery.gate2_internal_abandonment() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE gate_kind text;opp uuid;current_outcome text;legacy_stage text;
BEGIN
 IF NEW.decision IS DISTINCT FROM 'NO_GO' OR OLD.decision IS NOT NULL THEN RETURN NEW;END IF;
 SELECT kind INTO gate_kind FROM p6one_delivery.gate_templates WHERE id=NEW.template_id;
 IF gate_kind NOT IN ('AVV','QUOTE') THEN RETURN NEW;END IF;
 IF NEW.target_type='opportunity' THEN opp:=NEW.target_id;
 ELSIF NEW.target_type='quote' THEN SELECT opportunity_id INTO opp FROM public.commercial_documents WHERE id=NEW.target_id AND organization_id=NEW.organization_id AND document_type='quote';
 END IF;
 IF opp IS NULL THEN RETURN NEW;END IF;
 SELECT commercial_outcome,stage INTO current_outcome,legacy_stage FROM public.commercial_opportunities WHERE id=opp AND organization_id=NEW.organization_id FOR UPDATE;
 -- A post-contract NOGO never silently cancels an accepted engagement or its project.
 IF current_outcome IS NOT NULL OR legacy_stage IN ('won','lost')
 OR EXISTS(SELECT 1 FROM public.commercial_documents WHERE organization_id=NEW.organization_id AND opportunity_id=opp AND (document_type='order' OR client_accepted_at IS NOT NULL))
 OR EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id=NEW.organization_id AND opportunity_id=opp) THEN RETURN NEW;END IF;
 PERFORM p6one_delivery.opportunity_update(NEW.organization_id,gen_random_uuid(),opp,
  jsonb_build_object('outcome','abandoned','outcomeDetails',jsonb_build_object('lossReason','internal_abandonment','comment','NOGO interne de construction de l’offre ; revue canonique '||NEW.id::text||'. Aucun refus client déduit.')),
  'NOGO interne — revue '||NEW.id::text||' — '||coalesce(NEW.reason,''));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.gate2_internal_abandonment() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER gate2_internal_abandonment AFTER UPDATE OF decision ON p6one_delivery.gate_reviews
 FOR EACH ROW EXECUTE FUNCTION p6one_delivery.gate2_internal_abandonment();
COMMIT;
