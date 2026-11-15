-- A won outcome must keep pointing at the quote version that is still approved.
-- Quote acceptance freezes the document, but a newer QUOTE review can supersede
-- the prior GO. The governed outcome command must therefore recheck the latest
-- accepted quote at the moment the outcome row is written.
BEGIN;

CREATE OR REPLACE FUNCTION p6one_delivery.opportunity_outcome_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path=pg_catalog
AS $function$
DECLARE approved_quote uuid;outcome_changed boolean;stage_became_won boolean:=false;
BEGIN
 outcome_changed:=(NEW.commercial_outcome,NEW.outcome_recorded_at,NEW.outcome_details)
  IS DISTINCT FROM (OLD.commercial_outcome,OLD.outcome_recorded_at,OLD.outcome_details);
 -- Existing legacy INSERTs, including an imported stage already equal to won,
 -- are not transitions and therefore do not acquire a new proof requirement.
 IF TG_OP='UPDATE' THEN
  stage_became_won:=NEW.stage='won' AND NEW.stage IS DISTINCT FROM OLD.stage;
 END IF;

 IF outcome_changed THEN
  IF OLD.commercial_outcome IS NOT NULL THEN
   RAISE EXCEPTION 'OPPORTUNITY_OUTCOME_IMMUTABLE';
  END IF;
  -- Preserve the existing command-only boundary for public-table writers.
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN
   RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';
  END IF;
  PERFORM p6one_delivery.target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE');
 END IF;

 -- The historical stage transition remains a WRITE command path: do not add
 -- APPROVE to it. It must nevertheless stay inside the governed command so the
 -- private review and PTF evidence cannot be bypassed by a raw table update.
 IF stage_became_won THEN
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN
   RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';
  END IF;
 END IF;

 IF TG_OP='UPDATE' AND ((outcome_changed AND NEW.commercial_outcome='won') OR stage_became_won) THEN
  -- This is the same deterministic quote selected by opportunity_update for
  -- client/PTF evidence. Do not let an older approved quote mask a newer,
  -- superseding quote whose effective review is no longer GO and fresh.
  SELECT q.id INTO approved_quote
  FROM public.commercial_documents q
  WHERE q.organization_id=NEW.organization_id
   AND q.opportunity_id=NEW.id
   AND q.document_type='quote'
   AND q.client_accepted_at IS NOT NULL
   AND q.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
  ORDER BY q.client_accepted_at DESC,q.id
  LIMIT 1;

  IF approved_quote IS NULL THEN
   RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';
  END IF;
  -- opportunity_update already owns the opportunity lock. AVV/HANDOVER use the
  -- same opportunity -> quote order; quote-only reviews never lock back to the
  -- opportunity, so this does not introduce a reverse lock edge.
  PERFORM p6one_delivery.lock_target(NEW.organization_id,'quote',approved_quote);
  IF NOT p6one_delivery.gate_approved(NEW.organization_id,'quote',approved_quote,'QUOTE') THEN
   RAISE EXCEPTION 'QUOTE_REVIEW_REQUIRED';
  END IF;
 END IF;

 -- Preserved verbatim from 20261014123000_p6one_opportunity_postmortem_completion.
 IF NEW.business_postmortem IS DISTINCT FROM OLD.business_postmortem THEN
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';END IF;
  PERFORM p6one_delivery.target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE');
 END IF;
 RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION p6one_delivery.opportunity_outcome_guard() FROM PUBLIC,anon,authenticated;

COMMIT;

/*
LOCAL ROLLBACK — restore the function effective immediately before this delta.
The trigger itself is left installed and the post-mortem guard remains intact.

BEGIN;
CREATE OR REPLACE FUNCTION p6one_delivery.opportunity_outcome_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $rollback$
BEGIN
 IF (NEW.commercial_outcome,NEW.outcome_recorded_at,NEW.outcome_details) IS DISTINCT FROM (OLD.commercial_outcome,OLD.outcome_recorded_at,OLD.outcome_details) THEN
  IF OLD.commercial_outcome IS NOT NULL THEN RAISE EXCEPTION 'OPPORTUNITY_OUTCOME_IMMUTABLE';END IF;
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';END IF;
  PERFORM p6one_delivery.target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE');
 END IF;
 IF NEW.business_postmortem IS DISTINCT FROM OLD.business_postmortem THEN
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';END IF;
  PERFORM p6one_delivery.target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE');
 END IF;
 RETURN NEW;
END
$rollback$;
REVOKE ALL ON FUNCTION p6one_delivery.opportunity_outcome_guard() FROM PUBLIC,anon,authenticated;
COMMIT;
*/
