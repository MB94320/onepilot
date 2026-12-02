BEGIN;
SET LOCAL lock_timeout = '3s';

-- Restore prior guards. Issued records, snapshots and allocations are retained.
DO $patch$
DECLARE
 v_patch record;
 v_function regprocedure;
 v_definition text;
 v_old text;
 v_new text;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
    ($anchor$read_bdf_snapshot$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'export') IS NOT TRUE
    OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'EXPORT')$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE$anchor$),
    ($anchor$read_bl_snapshot$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'export') IS NOT TRUE
    OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'EXPORT')$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE$anchor$),
    ($anchor$read_accepted_bl_source$anchor$,$anchor$uuid,text,boolean$anchor$,$anchor$ IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) AND NOT EXISTS (
   SELECT FROM p6one_billing_drafts.issued_references receipt
   WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl'
     AND p6one_billing_drafts.billing_objects_allowed(p_tenant,receipt.draft_id,CASE WHEN p_approve THEN 'APPROVE' ELSE 'READ' END)
 ) THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;$anchor$,$anchor$ IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;$anchor$),
    ($anchor$read_accepted_bl_source$anchor$,$anchor$uuid,text,boolean$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','view') IS TRUE$anchor$),
    ($anchor$read_accepted_bl_source$anchor$,$anchor$uuid,text,boolean$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'approve') IS TRUE$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE$anchor$),
    ($anchor$bdf_issue_state$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS TRUE
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE')
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE')$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE$anchor$),
    ($anchor$bl_issue_state$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS TRUE
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE')
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE')$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE$anchor$),
    ($anchor$issue_bdf$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$ v_source:=p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE') OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE') THEN
   RAISE EXCEPTION 'BDF_ISSUE_DENIED' USING ERRCODE='42501';
 END IF;$anchor$,$anchor$ v_source:=p6one_billing_drafts.get_draft(p_tenant,p_id);$anchor$),
    ($anchor$issue_bdf$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS NOT TRUE$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE$anchor$),
    ($anchor$issue_bl$anchor$,$anchor$uuid,uuid,integer$anchor$,$anchor$ v_source := p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE') OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE') THEN
   RAISE EXCEPTION 'BILLING_ISSUE_DENIED' USING ERRCODE='42501';
 END IF;$anchor$,$anchor$ v_source := p6one_billing_drafts.get_draft(p_tenant,p_id);$anchor$),
    ($anchor$issue_bl$anchor$,$anchor$uuid,uuid,integer$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS NOT TRUE$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE$anchor$),
    ($anchor$get_draft$anchor$,$anchor$uuid,uuid$anchor$,$anchor$ IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'READ') THEN
   RAISE EXCEPTION 'BILLING_DRAFT_READ_DENIED' USING ERRCODE='42501';
 END IF;
 IF (v_draft.project_id IS NOT NULL$anchor$,$anchor$ IF (v_draft.project_id IS NOT NULL$anchor$),
    ($anchor$get_draft$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS NOT TRUE$anchor$,$anchor$(p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE
      AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','create') IS NOT TRUE)$anchor$),
    ($anchor$save$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$ IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,v_id,'WRITE') THEN
   RAISE EXCEPTION 'BILLING_DRAFT_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 INSERT INTO public.canonical_audit_events$anchor$,$anchor$ INSERT INTO public.canonical_audit_events$anchor$),
    ($anchor$save$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$ IF p_id IS NOT NULL AND NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE') THEN
   RAISE EXCEPTION 'BILLING_DRAFT_WRITE_DENIED' USING ERRCODE='42501';
 END IF;
 IF (p_id IS NULL) <> (p_expected_version IS NULL)$anchor$,$anchor$ IF (p_id IS NULL) <> (p_expected_version IS NULL)$anchor$),
    ($anchor$save$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,v_action)$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing',v_action)$anchor$)
 ) AS patches(name,args,original,replacement)
 LOOP
   v_function := to_regprocedure(format('p6one_billing_drafts.%I(%s)',v_patch.name,v_patch.args));
   IF v_function IS NULL THEN
     RAISE EXCEPTION 'BILLING_TENANT_MODE_MISSING_FUNCTION: %',v_patch.name;
   END IF;
   v_definition := pg_get_functiondef(v_function);
   v_old := replace(v_patch.original,chr(13)||chr(10),chr(10));
   v_new := replace(v_patch.replacement,chr(13)||chr(10),chr(10));
   IF position(v_old IN v_definition)=0 AND position(chr(13)||chr(10) IN v_definition)>0 THEN
     v_old := replace(v_old,chr(10),chr(13)||chr(10));
     v_new := replace(v_new,chr(10),chr(13)||chr(10));
   END IF;
   IF length(v_definition)-length(replace(v_definition,v_old,''))<>length(v_old) THEN
     RAISE EXCEPTION 'BILLING_TENANT_MODE_CONTRACT_CHANGED: % (% chars)',v_patch.name,length(v_old);
   END IF;
   EXECUTE replace(v_definition,v_old,v_new);
 END LOOP;
END
$patch$;

DROP FUNCTION p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text);
DROP FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text);
DROP FUNCTION p6one_billing_drafts.founder_decision(uuid,text,text,text,uuid);
DROP FUNCTION p6one_billing_drafts.is_founder_tenant_mode(uuid);

COMMIT;
