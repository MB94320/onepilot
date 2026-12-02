\set ON_ERROR_STOP on
-- Use the synthetic invoice chain only. The V5.1 central resolver is stubbed.
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT current_setting('p6one.test_founder',true)='yes' $$;
CREATE OR REPLACE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE
 AS $$ SELECT CASE WHEN NOT public.is_organization_member($1) THEN NULL
   WHEN current_setting('p6one.test_founder',true)='yes' THEN
     CASE current_setting('p6one.test_tenant_mode',true)
       WHEN 'yes' THEN 'tenant_admin' WHEN 'owner' THEN 'tenant_owner' ELSE 'platform_founder' END
   ELSE 'tenant_owner' END $$;
CREATE FUNCTION public.p6one_authorization_decision(p_tenant uuid,p_module text,p_action text,p_scope text,p_scope_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('source',CASE
   WHEN current_setting('p6one.test_wrong_source',true)='yes' THEN 'platform_founder'
   WHEN current_setting('p6one.test_deny_scope',true)=p_scope
    AND coalesce(current_setting('p6one.test_deny_action',true),'') IN ('',p_action) THEN 'explicit_deny'
   ELSE 'founder_demo_tenant' END,
   'allowed',public.is_organization_member(p_tenant)
     AND public.current_organization_role(p_tenant) IN ('tenant_admin','tenant_owner')
     AND CASE WHEN p_scope='finance.billing' THEN p_scope_id IS NULL AND p_module='finance'
              ELSE p_scope IN ('document','client','project','contract') AND p_scope_id IS NOT NULL END
     AND NOT (coalesce(current_setting('p6one.test_deny_scope',true),'')=p_scope
       AND coalesce(current_setting('p6one.test_deny_action',true),'') IN ('',p_action)))
$$;
CREATE TEMP TABLE billing_role_original AS
 SELECT oid,proacl,prosecdef,proconfig,pg_get_functiondef(oid) AS definition
 FROM pg_proc WHERE pronamespace='p6one_billing_drafts'::regnamespace;

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-tenant-mode.sql

BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='no';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL p6one.test_document_read='yes';
SET LOCAL p6one.test_approval='yes';
SET LOCAL p6one.test_export='yes';
SET LOCAL p6one.test_founder='yes';
SET LOCAL p6one.test_tenant_mode='yes';
DO $proof$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_other uuid:='10000000-0000-0000-0000-000000000002';
 v_prior_bl text:='BL-'||extract(year FROM current_date)::integer||'-002';
 v_input jsonb:='{"kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"description":"Founder DEMO","quantity":"0.1","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_bl uuid;
 v_bdf uuid;
 v_receipt jsonb;
BEGIN
 v_bl:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 IF public.p6one_billing_document_draft_get(v_tenant,v_bl)->>'id' IS DISTINCT FROM v_bl::text
    OR public.p6one_billing_document_bl_issue_state(v_tenant,v_bl)->>'canIssue' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Founder draft or issue state unavailable'; END IF;
 v_receipt:=public.p6one_billing_document_issue_bl(v_tenant,v_bl,1);
 IF v_receipt IS DISTINCT FROM public.p6one_billing_document_issue_bl(v_tenant,v_bl,1)
    OR public.p6one_billing_document_bl_snapshot(v_tenant,v_bl) IS NULL
 THEN RAISE EXCEPTION 'Founder BL receipt or PDF snapshot unavailable'; END IF;
 v_bdf:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,jsonb_set(v_input,'{kind}','"bdf"'))->>'id')::uuid;
 PERFORM set_config('p6one.test_deny_scope','finance.billing',true);
 PERFORM set_config('p6one.test_deny_action','APPROVE',true);
 IF public.p6one_billing_document_bdf_issue_state(v_tenant,v_bdf)->>'canIssue' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'Finance billing APPROVE deny ignored in BdF state'; END IF;
 BEGIN
   PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_bdf,1,'[]');
   RAISE EXCEPTION 'Finance billing APPROVE deny ignored in BdF command';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_deny_scope','document',true);
 PERFORM set_config('p6one.test_deny_action','EXPORT',true);
 BEGIN
   PERFORM public.p6one_billing_document_bl_snapshot(v_tenant,v_bl);
   RAISE EXCEPTION 'Document-level EXPORT deny ignored in PDF snapshot';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_deny_scope','client',true);
 PERFORM set_config('p6one.test_deny_action','READ',true);
 BEGIN
   PERFORM public.p6one_billing_document_bl_availability(v_tenant,v_prior_bl);
   RAISE EXCEPTION 'Client-level READ deny ignored in available balance';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input);
   RAISE EXCEPTION 'Client-level READ deny ignored in draft save';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_deny_scope','',true);
 PERFORM set_config('p6one.test_deny_action','',true);
 IF public.p6one_billing_document_bl_availability(v_tenant,v_prior_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '1000'
 THEN RAISE EXCEPTION 'Accepted BL balance not visible'; END IF;
 v_receipt:=public.p6one_billing_document_issue_bdf(v_tenant,v_bdf,1,
   jsonb_build_array(jsonb_build_object('blReference',v_prior_bl,'blLineNumber',1)));
 IF v_receipt->>'reference' !~ '^BFA-[0-9]{4}-007$'
    OR public.p6one_billing_document_bdf_snapshot(v_tenant,v_bdf) IS NULL
    OR public.p6one_billing_document_bl_availability(v_tenant,v_prior_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '0'
 THEN RAISE EXCEPTION 'Partial BdF failed to reserve remaining balance or freeze a snapshot'; END IF;
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 PERFORM set_config('p6one.test_wrong_source','yes',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,v_bl);
   RAISE EXCEPTION 'Noncanonical Founder decision fell back to the legacy scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_wrong_source','no',true);
 PERFORM set_config('p6one.test_tenant_mode','owner',true);
 PERFORM set_config('p6one.test_deny_scope','document',true);
 PERFORM set_config('p6one.test_deny_action','READ',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,v_bl);
   RAISE EXCEPTION 'Founder owner bypassed exact document decision through legacy scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_deny_scope','',true);
 PERFORM set_config('p6one.test_deny_action','',true);
 PERFORM set_config('p6one.test_tenant_mode','yes',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_other,v_bl);
   RAISE EXCEPTION 'Intertenant draft access admitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,v_bl);
   RAISE EXCEPTION 'AAL1 draft access admitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_exact_scope','no',true);
 PERFORM set_config('p6one.test_tenant_mode','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,v_bl);
   RAISE EXCEPTION 'Platform mode without a legacy right admitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_founder','no',true);
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 IF public.p6one_billing_document_draft_get(v_tenant,v_bl)->>'id' IS DISTINCT FROM v_bl::text
 THEN RAISE EXCEPTION 'Ordinary account legacy scope regressed'; END IF;
END
$proof$;
COMMIT;

DO $preserved$
BEGIN
 IF EXISTS (SELECT FROM billing_role_original saved JOIN pg_proc current USING(oid)
   WHERE (current.proacl,current.prosecdef,current.proconfig) IS DISTINCT FROM
     (saved.proacl,saved.prosecdef,saved.proconfig))
    OR has_function_privilege('authenticated','p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text)','EXECUTE')
    OR has_function_privilege('anon','p6one_billing_drafts.billing_action_allowed(uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'RPC metadata changed or helper exposed'; END IF;
END
$preserved$;
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-tenant-mode-rollback.sql
DO $rollback$
BEGIN
 IF EXISTS (SELECT FROM billing_role_original WHERE pg_get_functiondef(oid) IS DISTINCT FROM definition)
    OR to_regprocedure('p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text)') IS NOT NULL
    OR (SELECT count(*) FROM p6one_billing_drafts.issued_references WHERE document_type='bdf')<>7
 THEN RAISE EXCEPTION 'Legacy bodies were not restored or issued records were lost'; END IF;
 RAISE NOTICE 'PASS Founder V5.1 scoped BL/BdF consumer chain, AAL2, object denies, legacy behavior, metadata and rollback';
END
$rollback$;

\ir billing-canonical-tenant-mode.pg.sql
