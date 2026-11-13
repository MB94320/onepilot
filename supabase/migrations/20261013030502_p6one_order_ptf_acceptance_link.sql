-- New order versions explicitly reference the already approved/accepted PTF.
-- Historical rows remain untouched and unproven, never automatically backfilled.
BEGIN;
ALTER TABLE p6one_delivery.order_versions
 ADD COLUMN ptf_version_id uuid REFERENCES p6one_delivery.ptf_versions(id),
 ADD COLUMN ptf_client_event_id uuid REFERENCES p6one_delivery.ptf_client_events(id);
ALTER TABLE p6one_delivery.order_versions ALTER COLUMN created_at SET DEFAULT clock_timestamp();
CREATE INDEX order_versions_ptf_idx ON p6one_delivery.order_versions(ptf_version_id);
CREATE INDEX order_versions_ptf_client_idx ON p6one_delivery.order_versions(ptf_client_event_id);
CREATE FUNCTION p6one_delivery.order_ptf_acceptance_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v p6one_delivery.ptf_versions%ROWTYPE;e p6one_delivery.ptf_client_events%ROWTYPE;
 q public.commercial_documents%ROWTYPE;cv p6one_delivery.costing_versions%ROWTYPE;
BEGIN
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE organization_id=NEW.organization_id AND id=NEW.costing_version_id;
 SELECT * INTO q FROM public.commercial_documents WHERE organization_id=NEW.organization_id AND id=cv.quote_id AND document_type='quote';
 SELECT * INTO v FROM p6one_delivery.ptf_versions WHERE organization_id=NEW.organization_id AND quote_id=q.id ORDER BY version DESC LIMIT 1;
 -- Existing routes not using the PTF model retain their existing contract.
 IF v.id IS NULL THEN RETURN NEW;END IF;
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.target_guard(NEW.organization_id,'order',NEW.order_id,CASE WHEN TG_OP='INSERT' THEN 'WRITE' ELSE 'APPROVE' END);
 PERFORM p6one_delivery.lock_target(NEW.organization_id,'quote',q.id);
 SELECT * INTO e FROM p6one_delivery.ptf_client_events WHERE organization_id=NEW.organization_id AND ptf_version_id=v.id ORDER BY event_sequence DESC LIMIT 1;
 IF v.status<>'APPROVED' OR v.costing_version_id IS DISTINCT FROM cv.id OR e.id IS NULL OR e.event_type<>'ACCEPTED'
 OR e.quote_id IS DISTINCT FROM q.id OR e.client_id IS DISTINCT FROM q.third_party_id THEN RAISE EXCEPTION 'PTF_CLIENT_ACCEPTANCE_REQUIRED';END IF;
 IF TG_OP='INSERT' THEN
  NEW.ptf_version_id:=v.id;NEW.ptf_client_event_id:=e.id;
 ELSIF NEW.status='PUBLISHED' AND (NEW.ptf_version_id IS DISTINCT FROM v.id OR NEW.ptf_client_event_id IS DISTINCT FROM e.id) THEN
  RAISE EXCEPTION 'PTF_ORDER_LINK_STALE';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.order_ptf_acceptance_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER order_ptf_acceptance_guard BEFORE INSERT OR UPDATE ON p6one_delivery.order_versions
FOR EACH ROW EXECUTE FUNCTION p6one_delivery.order_ptf_acceptance_guard();
COMMIT;
