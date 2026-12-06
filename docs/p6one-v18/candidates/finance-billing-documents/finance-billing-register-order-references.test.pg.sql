\set ON_ERROR_STOP on
-- Run on an empty disposable PostgreSQL database.
\ir finance-billing-draft-order-source.test.pg.sql
\ir finance-billing-draft-order-source.sql

CREATE TABLE public.finance_billing_document_drafts (
 id uuid PRIMARY KEY,organization_id uuid,created_by uuid,kind text,created_at timestamptz,body jsonb
);
CREATE TABLE p6one_billing_drafts.bdf_line_allocations (organization_id uuid,bdf_reference text,bl_reference text);
CREATE FUNCTION p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean) RETURNS jsonb
 LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
CREATE FUNCTION p6one_billing_drafts.billing_lifecycle_status(uuid,uuid) RETURNS text
 LANGUAGE sql AS $$SELECT NULL::text$$;
CREATE FUNCTION public.p6one_billing_document_draft_get(p_tenant uuid,p_id uuid) RETURNS jsonb
 LANGUAGE plpgsql AS $$DECLARE v_body jsonb; BEGIN
 SELECT body INTO STRICT v_body FROM public.finance_billing_document_drafts WHERE organization_id=p_tenant AND id=p_id;
 RETURN v_body;
 END$$;
CREATE FUNCTION public.p6one_billing_document_bdf_issue_state(uuid,uuid) RETURNS jsonb LANGUAGE sql
 AS $$SELECT '{"reference":"BFA-2026-002","issuedAt":"2026-12-01T10:00:00Z"}'::jsonb$$;

\ir finance-billing-document-register.sql
\ir finance-billing-bdf-register-related-bl.sql
-- Replay just the canonical lifecycle change to the author register.
DO $fixture$
BEGIN
 EXECUTE replace(pg_get_functiondef('p6one_billing_drafts.read_register(uuid,text,uuid,integer)'::regprocedure),
 $old$     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',$old$,
 $new$     'reference',v_issue->'reference','issuedAt',v_issue->'issuedAt',
     'lifecycleStatus',CASE WHEN v_issue->>'reference' IS NOT NULL
       THEN p6one_billing_drafts.billing_lifecycle_status(p_tenant,(v_draft->>'id')::uuid) END,$new$);
END
$fixture$;

INSERT INTO public.finance_billing_document_drafts
VALUES ('a0000000-0000-4000-8000-000000000001',:'org',auth.uid(),'bdf',now(),
 jsonb_build_object('id','a0000000-0000-4000-8000-000000000001','kind','bdf','clientId',:'client','currency','EUR',
  'version',1,'lines',jsonb_build_array(
   jsonb_build_object('lineNumber',1,'orderId',:'order','totalCents','6000'),
   jsonb_build_object('lineNumber',2,'orderId',:'order','totalCents','6000'),
   jsonb_build_object('lineNumber',3,'orderId',:'other_order','totalCents','6000'),
   jsonb_build_object('lineNumber',4,'orderId',:'no_publication','totalCents','6000'))));
INSERT INTO p6one_billing_drafts.bdf_line_allocations VALUES(:'org','BFA-2026-002','BL-2026-002');
\ir finance-billing-register-order-references.sql

SET ROLE authenticated;
SELECT pg_temp.ok(public.p6one_billing_document_register(:'org','bdf')#>'{rows,0,relatedOrderReferences}'='["ORDER-2026-009"]',
 'exact published order only, duplicate deduped, foreign client and draft publication excluded');
SELECT pg_temp.ok(public.p6one_billing_document_register(:'org','bdf')#>'{rows,0,relatedDeliveryReferences}'='["BL-2026-002"]',
 'delivery link remains present');
SET fixture.refused_id=:'order';
SELECT pg_temp.ok(public.p6one_billing_document_register(:'org','bdf')#>'{rows,0,relatedOrderReferences}' IS NULL,
 'Commerce exact refusal hides reference without removing authorized billing row');
SET fixture.refused_id='';
RESET ROLE;
INSERT INTO public.canonical_access_grants VALUES(:'org',auth.uid(),'commerce','READ','deny','contract',:'order',now()-interval '1 minute',NULL,NULL);
SET ROLE authenticated;
SELECT pg_temp.ok(public.p6one_billing_document_register(:'org','bdf')#>'{rows,0,relatedOrderReferences}' IS NULL,
 'explicit active deny hides the order reference');
RESET ROLE;
\ir finance-billing-register-order-references-rollback.sql
SET ROLE authenticated;
SELECT pg_temp.ok(public.p6one_billing_document_register(:'org','bdf')#>'{rows,0,relatedOrderReferences}' IS NULL,
 'rollback removes only the projection');
SELECT pg_temp.ok(public.p6one_billing_document_register(:'org','bdf')#>'{rows,0,relatedDeliveryReferences}'='["BL-2026-002"]',
 'rollback preserves the billing and delivery links');
RESET ROLE;
\echo P6ONE_TEST_PASS authored billing order references, publication and Commerce refusals, deduplication and rollback
