BEGIN;
SET LOCAL lock_timeout = '3s';

-- Candidate V5.1. Install only after canonical Founder DEMO tenant authority.
-- Preserve all existing RPC signatures, ACLs, RLS, ownership and workflow checks.
CREATE FUNCTION p6one_billing_drafts.is_founder_tenant_mode(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT public.is_platform_superadmin() IS TRUE
    AND coalesce(public.current_organization_role(p_tenant) IN ('tenant_admin','tenant_owner'),false)
$fn$;

CREATE FUNCTION p6one_billing_drafts.founder_decision(
 p_tenant uuid,p_module text,p_permission text,p_scope text,p_scope_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT coalesce(decision->>'source'='founder_demo_tenant' AND decision->'allowed'='true'::jsonb,false)
 FROM (SELECT public.p6one_authorization_decision(p_tenant,p_module,p_permission,p_scope,p_scope_id) AS decision) AS result
$fn$;

CREATE FUNCTION p6one_billing_drafts.billing_action_allowed(p_tenant uuid,p_action text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT CASE WHEN p6one_billing_drafts.is_founder_tenant_mode(p_tenant) THEN
   p6one_billing_drafts.founder_decision(p_tenant,'finance','READ','finance.billing',NULL)
   AND CASE p_action
     WHEN 'read_draft' THEN true
     WHEN 'view' THEN true
     WHEN 'create' THEN p6one_billing_drafts.founder_decision(p_tenant,'finance','WRITE','finance.billing',NULL)
     WHEN 'edit' THEN p6one_billing_drafts.founder_decision(p_tenant,'finance','WRITE','finance.billing',NULL)
     WHEN 'approve' THEN p6one_billing_drafts.founder_decision(p_tenant,'finance','APPROVE','finance.billing',NULL)
     WHEN 'issue' THEN p6one_billing_drafts.founder_decision(p_tenant,'finance','WRITE','finance.billing',NULL)
                    AND p6one_billing_drafts.founder_decision(p_tenant,'finance','APPROVE','finance.billing',NULL)
     WHEN 'export' THEN p6one_billing_drafts.founder_decision(p_tenant,'finance','EXPORT','finance.billing',NULL)
     ELSE false
   END
 ELSE CASE p_action
   WHEN 'read_draft' THEN p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE
                       OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','create') IS TRUE
   WHEN 'approve' THEN p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE
   WHEN 'issue' THEN p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE
   ELSE p6one_finance_period.scope_allowed(p_tenant,'finance.billing',p_action) IS TRUE
 END END
$fn$;

-- Called within the existing guarded RPCs only. Draft and each related object
-- are resolved using the requested organization, then authorized by the central decision.
CREATE FUNCTION p6one_billing_drafts.billing_objects_allowed(p_tenant uuid,p_id uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT CASE WHEN p6one_billing_drafts.is_founder_tenant_mode(p_tenant) THEN
   EXISTS (
     SELECT FROM public.finance_billing_document_drafts d
     JOIN public.external_organizations party
       ON party.organization_id=d.organization_id AND party.id=d.client_id
     WHERE d.organization_id=p_tenant AND d.id=p_id
       AND p6one_billing_drafts.founder_decision(p_tenant,'finance','READ','document',d.id)
       AND (p_permission='READ' OR p6one_billing_drafts.founder_decision(p_tenant,'finance',p_permission,'document',d.id))
       AND p6one_billing_drafts.founder_decision(p_tenant,'commerce','READ','client',party.id)
       AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles) IS TRUE
       AND NOT EXISTS (
         SELECT FROM (
           SELECT d.project_id
           UNION
           SELECT line.project_id FROM public.finance_billing_document_draft_lines line
           WHERE line.organization_id=p_tenant AND line.draft_id=d.id
         ) AS related(project_id)
         WHERE project_id IS NOT NULL AND (
           public.p6one_authorize(p_tenant,'projects','READ','project',project_id) IS NOT TRUE
           OR NOT p6one_billing_drafts.founder_decision(p_tenant,'finance','READ','project',project_id)
           OR (p_permission<>'READ' AND NOT p6one_billing_drafts.founder_decision(p_tenant,'finance',p_permission,'project',project_id))
         )
       )
       AND NOT EXISTS (
         SELECT FROM public.finance_billing_document_draft_lines line
         WHERE line.organization_id=p_tenant AND line.draft_id=d.id AND line.order_id IS NOT NULL
           AND NOT p6one_billing_drafts.founder_decision(p_tenant,'commerce','READ','contract',line.order_id)
       )
   )
 ELSE true END
$fn$;

REVOKE ALL ON FUNCTION p6one_billing_drafts.is_founder_tenant_mode(uuid),
 p6one_billing_drafts.founder_decision(uuid,text,text,text,uuid),
 p6one_billing_drafts.billing_action_allowed(uuid,text),
 p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text) FROM PUBLIC, anon, authenticated, service_role;

DO $patch$
DECLARE
 v_patch record;
 v_function regprocedure;
 v_definition text;
 v_old text;
 v_new text;
BEGIN
 FOR v_patch IN SELECT * FROM (VALUES
    ($anchor$save$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing',v_action)$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,v_action)$anchor$),
    ($anchor$save$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$ IF (p_id IS NULL) <> (p_expected_version IS NULL)$anchor$,$anchor$ IF p_id IS NOT NULL AND NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE') THEN
   RAISE EXCEPTION 'BILLING_DRAFT_WRITE_DENIED' USING ERRCODE='42501';
 END IF;
 IF (p_id IS NULL) <> (p_expected_version IS NULL)$anchor$),
    ($anchor$save$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$ INSERT INTO public.canonical_audit_events$anchor$,$anchor$ IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,v_id,'WRITE') THEN
   RAISE EXCEPTION 'BILLING_DRAFT_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 INSERT INTO public.canonical_audit_events$anchor$),
    ($anchor$get_draft$anchor$,$anchor$uuid,uuid$anchor$,$anchor$(p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE
      AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','create') IS NOT TRUE)$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'read_draft') IS NOT TRUE$anchor$),
    ($anchor$get_draft$anchor$,$anchor$uuid,uuid$anchor$,$anchor$ IF (v_draft.project_id IS NOT NULL$anchor$,$anchor$ IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'READ') THEN
   RAISE EXCEPTION 'BILLING_DRAFT_READ_DENIED' USING ERRCODE='42501';
 END IF;
 IF (v_draft.project_id IS NOT NULL$anchor$),
    ($anchor$issue_bl$anchor$,$anchor$uuid,uuid,integer$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS NOT TRUE$anchor$),
    ($anchor$issue_bl$anchor$,$anchor$uuid,uuid,integer$anchor$,$anchor$ v_source := p6one_billing_drafts.get_draft(p_tenant,p_id);$anchor$,$anchor$ v_source := p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE') OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE') THEN
   RAISE EXCEPTION 'BILLING_ISSUE_DENIED' USING ERRCODE='42501';
 END IF;$anchor$),
    ($anchor$issue_bdf$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS NOT TRUE$anchor$),
    ($anchor$issue_bdf$anchor$,$anchor$uuid,uuid,integer,jsonb$anchor$,$anchor$ v_source:=p6one_billing_drafts.get_draft(p_tenant,p_id);$anchor$,$anchor$ v_source:=p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE') OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE') THEN
   RAISE EXCEPTION 'BDF_ISSUE_DENIED' USING ERRCODE='42501';
 END IF;$anchor$),
    ($anchor$bl_issue_state$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS TRUE
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE')
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE')$anchor$),
    ($anchor$bdf_issue_state$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS TRUE
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'WRITE')
   AND p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE')$anchor$),
    ($anchor$read_accepted_bl_source$anchor$,$anchor$uuid,text,boolean$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'approve') IS TRUE$anchor$),
    ($anchor$read_accepted_bl_source$anchor$,$anchor$uuid,text,boolean$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','view') IS TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE$anchor$),
    ($anchor$read_accepted_bl_source$anchor$,$anchor$uuid,text,boolean$anchor$,$anchor$ IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;$anchor$,$anchor$ IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) AND NOT EXISTS (
   SELECT FROM p6one_billing_drafts.issued_references receipt
   WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl'
     AND p6one_billing_drafts.billing_objects_allowed(p_tenant,receipt.draft_id,CASE WHEN p_approve THEN 'APPROVE' ELSE 'READ' END)
 ) THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;$anchor$),
    ($anchor$read_bl_snapshot$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'export') IS NOT TRUE
    OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'EXPORT')$anchor$),
    ($anchor$read_bdf_snapshot$anchor$,$anchor$uuid,uuid$anchor$,$anchor$p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE$anchor$,$anchor$p6one_billing_drafts.billing_action_allowed(p_tenant,'export') IS NOT TRUE
    OR NOT p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'EXPORT')$anchor$)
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

COMMIT;
