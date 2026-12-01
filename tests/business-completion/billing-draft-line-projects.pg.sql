\set ON_ERROR_STOP on
-- Run only against an empty, disposable local PostgreSQL database.
\ir billing-document-drafts.pg.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-draft-line-projects.sql

BEGIN;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000011');
INSERT INTO public.organizations VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
INSERT INTO public.external_organizations VALUES
 ('10000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000001');
INSERT INTO public.project_projects (id,organization_id,currency,source_snapshot) VALUES
 ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR','{"third_party_id":"10000000-0000-0000-0000-000000000021"}'),
 ('10000000-0000-0000-0000-000000000072','10000000-0000-0000-0000-000000000001','EUR','{"third_party_id":"10000000-0000-0000-0000-000000000021"}'),
 ('10000000-0000-0000-0000-000000000073','10000000-0000-0000-0000-000000000002','EUR','{"third_party_id":"10000000-0000-0000-0000-000000000021"}');
SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
DO $test$
DECLARE
 v_tenant uuid := '10000000-0000-0000-0000-000000000001';
 v_input jsonb := '{
  "kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,
  "lines":[
   {"description":"Prestation A","projectId":"10000000-0000-0000-0000-000000000071","quantity":"1","unit":"hour","unitPriceExcludingTax":"100"},
   {"description":"Prestation B","projectId":"10000000-0000-0000-0000-000000000072","quantity":"2","unit":"day","unitPriceExcludingTax":"200"}
  ]}';
 v_read jsonb;
 v_id uuid;
 v_legacy_id uuid;
 v_no_line_projects jsonb;
BEGIN
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,'00000000-0000-0000-0000-000000000000');
   RAISE EXCEPTION 'missing draft accepted';
 EXCEPTION WHEN no_data_found THEN
   IF SQLERRM <> 'BILLING_DRAFT_NOT_FOUND_LINE_PROJECTS_V1' THEN RAISE; END IF;
 END;
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,'00000000-0000-0000-0000-000000000000');
   RAISE EXCEPTION 'AAL1 bypassed capability probe';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 v_id := (public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 v_read := public.p6one_billing_document_draft_get(v_tenant,v_id);
 IF v_read->'lineProjectsVersion' IS DISTINCT FROM '1'::jsonb
    OR v_read->'lineProjectsStored' IS DISTINCT FROM 'true'::jsonb
    OR v_read#>>'{lines,0,projectId}' IS DISTINCT FROM '10000000-0000-0000-0000-000000000071'
    OR v_read#>>'{lines,1,projectId}' IS DISTINCT FROM '10000000-0000-0000-0000-000000000072'
    OR v_read#>>'{lines,0,orderId}' IS NOT NULL
    OR v_read#>>'{lines,1,totalCents}' IS DISTINCT FROM '40000' THEN
   RAISE EXCEPTION 'line projects or amounts changed';
 END IF;
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,1,(v_input-'lineProjectsVersion')#-'{lines,0,projectId}'#-'{lines,1,projectId}');
   RAISE EXCEPTION 'older client erased projects';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,1,jsonb_set(v_input,'{lines,0,projectId}','"10000000-0000-0000-0000-000000000073"'));
   RAISE EXCEPTION 'cross-tenant project accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 IF (public.p6one_billing_document_draft_get(v_tenant,v_id)->>'version')::integer IS DISTINCT FROM 1 THEN
   RAISE EXCEPTION 'rejected edit advanced version';
 END IF;
 v_no_line_projects := v_input#-'{lines,0,projectId}'#-'{lines,1,projectId}';
 v_legacy_id := (public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_no_line_projects-'lineProjectsVersion')->>'id')::uuid;
 IF public.p6one_billing_document_draft_get(v_tenant,v_legacy_id)->'lineProjectsStored' IS DISTINCT FROM 'false'::jsonb THEN
   RAISE EXCEPTION 'legacy draft mislabeled as explicit null project selection';
 END IF;
 PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,1,v_no_line_projects);
 v_read := public.p6one_billing_document_draft_get(v_tenant,v_id);
 IF v_read->'lineProjectsStored' IS DISTINCT FROM 'true'::jsonb
    OR v_read#>>'{lines,0,projectId}' IS NOT NULL OR v_read#>>'{lines,1,projectId}' IS NOT NULL THEN
   RAISE EXCEPTION 'explicitly cleared project selection was not persisted';
 END IF;
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,2,v_no_line_projects-'lineProjectsVersion');
   RAISE EXCEPTION 'legacy save accepted after explicit line project clear';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
END
$test$;
ROLLBACK;
