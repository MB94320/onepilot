BEGIN;
-- Private, invoker-only guard reused by the existing authorized command pipeline.
-- No new RPC, role, grant, master or waiver. Historical decisions are not rewritten.
CREATE FUNCTION p6one_delivery.project_closeout_unresolved(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL AND a.priority='critical' AND a.status NOT IN ('closed','completed','done','cancelled','archived'))
 OR EXISTS(SELECT 1 FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.criticality='critical' AND r.conformity NOT IN ('compliant','not_applicable'))
 OR EXISTS(SELECT 1 FROM public.project_nonconformities n WHERE n.organization_id=p_tenant AND n.project_id=p_project AND n.archived_at IS NULL AND n.status NOT IN ('closed','completed','cancelled'))
 OR NOT EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions v WHERE v.organization_id=p_tenant AND v.project_id=p_project AND v.kind='RETEX' AND v.status='VALIDATED');
$$;
REVOKE ALL ON FUNCTION p6one_delivery.project_closeout_unresolved(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION p6one_delivery.project_gate_ready(p_tenant uuid,p_project uuid,p_kind text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE d public.project_deliverables%ROWTYPE;dp p6one_delivery.delivery_policies%ROWTYPE;level text;counted integer:=0;
BEGIN
 IF NOT p6one_delivery.gate_approved(p_tenant,'project',p_project,'LAUNCH') THEN RETURN false;END IF;
 IF p_kind='DESIGN' THEN RETURN true;END IF;
 IF p_kind='CLOSURE' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||':'||p_project::text,613));
  IF p6one_delivery.project_closeout_unresolved(p_tenant,p_project) THEN RETURN false;END IF;
 END IF;
 IF p_kind='READY_FOR_DELIVERY' AND EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='DESIGN') AND NOT p6one_delivery.gate_approved(p_tenant,'project',p_project,'DESIGN') THEN RETURN false;END IF;
 FOR d IN SELECT * FROM public.project_deliverables WHERE organization_id=p_tenant AND project_id=p_project AND archived_at IS NULL AND lower(status) NOT IN ('archived','cancelled') LOOP
 counted:=counted+1;
 IF p_kind='CLOSURE' THEN
  IF d.internal_validation_status<>'SENT_TO_CLIENT' OR d.accepted_date IS NULL OR lower(coalesce(d.acceptance_decision,''))<>'accepted' OR btrim(coalesce(d.rejection_reason,''))<>'' THEN RETURN false;END IF;
 ELSE
  SELECT * INTO dp FROM p6one_delivery.delivery_policies WHERE organization_id=p_tenant AND deliverable_id=d.id;
  IF dp.deliverable_id IS NULL THEN RETURN false;END IF;
  FOREACH level IN ARRAY dp.required_levels LOOP
   IF NOT p6one_delivery.gate_approved(p_tenant,'deliverable',d.id,level,dp.producer_id,dp.segregated) THEN RETURN false;END IF;
  END LOOP;
 END IF;
 END LOOP;
 RETURN counted>0;
END $$;

-- Serialize existing Quality/requirement edits with the closure admission check.
CREATE FUNCTION p6one_delivery.project_closeout_source_lock() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.project_id IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||':'||NEW.project_id::text,613));
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.project_closeout_source_lock() FROM PUBLIC,anon,authenticated;
-- Run after the existing parent-NC guard: parent row first, advisory lock second.
CREATE TRIGGER p6_zz_closeout_source_lock BEFORE INSERT OR UPDATE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.project_closeout_source_lock();
CREATE TRIGGER p6_zz_closeout_source_lock BEFORE INSERT OR UPDATE ON public.project_nonconformities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.project_closeout_source_lock();
CREATE TRIGGER p6_zz_closeout_source_lock BEFORE INSERT OR UPDATE ON p6one_delivery.business_requirements FOR EACH ROW EXECUTE FUNCTION p6one_delivery.project_closeout_source_lock();

COMMIT;
