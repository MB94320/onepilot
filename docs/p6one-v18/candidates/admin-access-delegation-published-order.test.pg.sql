-- Run inside the established isolated exact-authority fixture.
RESET ROLE;
ALTER TABLE public.commercial_documents ADD COLUMN status text DEFAULT 'ISSUED';
ALTER TABLE public.commercial_documents ENABLE ROW LEVEL SECURITY;
CREATE TABLE p6one_delivery.order_versions (
 organization_id uuid,order_id uuid,version integer,lines jsonb,totals jsonb,status text,published_at timestamptz,
 UNIQUE(organization_id,order_id,version)
);
ALTER TABLE p6one_delivery.order_versions ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;
\ir published-order-delegation-projection.fixture.sql
INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
 VALUES ('contract','Commande publiée',true) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_module_registry VALUES ('commerce',true,'Commerce',40) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_plan_entitlements VALUES ('40000000-0000-4000-8000-000000000001','module.commerce',true) ON CONFLICT DO NOTHING;
CREATE TEMP TABLE published_order_delegation_baseline AS
 SELECT oid,oid::regprocedure::text AS signature,md5(prosrc) AS body_hash,proacl,proowner,prosecdef FROM pg_proc
 WHERE oid IN (
  'p6one_admin_access_delegation.supported(text,text,text)'::regprocedure,
  'p6one_admin_access_delegation.options(uuid)'::regprocedure,
  'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'::regprocedure,
  'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure,
  'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)'::regprocedure,
  'p6one_delivery.order_consultation(uuid,uuid)'::regprocedure,
  'p6one_admin_access_delegation.managed(uuid,uuid)'::regprocedure,
  'p6one_admin_access_delegation.read_grant(uuid,uuid)'::regprocedure
 );
\ir admin-access-delegation-published-order.sql
SELECT b.signature,b.body_hash AS before_md5,md5(p.prosrc) AS after_md5
 FROM published_order_delegation_baseline b JOIN pg_proc p USING (oid) ORDER BY 1;
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM published_order_delegation_baseline b JOIN pg_proc p USING (oid)
 WHERE (b.proacl,b.proowner,b.prosecdef) IS DISTINCT FROM (p.proacl,p.proowner,p.prosecdef)
),'the migration preserves ACLs and function authority');

BEGIN;
\set exact_order '70000000-0000-4000-8000-000000000311'
\set draft_order '70000000-0000-4000-8000-000000000312'
\set foreign_order '70000000-0000-4000-8000-000000000313'
\set fake_quote '70000000-0000-4000-8000-000000000314'
\set external_session '30000000-0000-4000-8000-000000000086'
INSERT INTO public.commercial_documents(id,organization_id,document_type)
 VALUES (:'exact_order',:'org','order'),(:'draft_order',:'org','order'),
  (:'foreign_order',:'outside','order'),(:'fake_quote',:'org','quote');
INSERT INTO p6one_delivery.order_versions
 SELECT company,document,version,'[{"id":"00000000-0000-4000-8000-000000001000","lot":"A",
    "designation":"One contract line","quantity":"1","unitPrice":"39.00","comment":"private","quoteLineId":"private"}]'::jsonb,
  '{"currency":"EUR","costMinor":2000}'::jsonb,version_status,published_at
 FROM (VALUES (:'org'::uuid,:'exact_order'::uuid,1,'PUBLISHED',statement_timestamp()),
              (:'org'::uuid,:'exact_order'::uuid,2,'DRAFT',NULL),
              (:'org'::uuid,:'draft_order'::uuid,1,'DRAFT',NULL),
              (:'outside'::uuid,:'foreign_order'::uuid,1,'PUBLISHED',statement_timestamp()),
              (:'org'::uuid,:'fake_quote'::uuid,1,'PUBLISHED',statement_timestamp()))
  sample(company,document,version,version_status,published_at);

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'exact_order'),'42501');
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options(:'org')->'options'
 @> '[{"module_key":"commerce","permission_key":"READ","scope_key":"contract"}]',
 'the already deployed catalogue offers the reviewed command tuple');
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external','contract',:'exact_order')->'options'
 @> '[{"module_key":"commerce","permission_key":"READ","scope_key":"contract"}]',
 'the existing object offer supports a recipient without Commerce READ');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'draft_order'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'foreign_order'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'fake_quote'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'external','Reject an unbounded order delegation','commerce','READ','contract',:'exact_order'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult one published order only',
 'commerce','READ','contract',:'exact_order',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS order_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'external')->'grant_ids'
 @> jsonb_build_array(:'order_grant'::text),'the external recipient’s exact assignment is visible on re-opening Administration');
SELECT public.assert_case(public.p6_admin_access_delegation_read(:'org',:'order_grant')->>'scope_id'=:'exact_order',
 'the exact grant receipt survives a governed second read');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_read(%L,%L)',:'outside',:'order_grant'),'42501');
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','commerce','READ','contract',:'exact_order')->>'source'='exact_delegation'
 AND NOT public.p6one_authorize(:'org','commerce','READ')
 AND NOT public.p6one_authorize(:'org','commerce','SHARE','contract',:'exact_order')
 AND NOT public.p6one_authorize(:'org','commerce','READ','contract',:'foreign_order'),
 'the issued delegation authorizes only the published exact read, without its module or SHARE');
SELECT public.p6_order_detail(:'org',:'exact_order',0,'consultation') AS order_projection \gset
SELECT public.assert_case((:'order_projection'::jsonb#>>'{publication,version}')='1'
 AND :'order_projection'::text !~ 'quoteLineId|costMinor|comment|title|reference',
 'the exact positive path only yields published sale lines');
SELECT public.assert_throws(format('SELECT public.p6_order_detail(%L,%L,0,%L)',:'outside',:'exact_order','consultation'),'42501');
RESET ROLE;
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,effect,status,submodule_keys,action_keys,permission_matrix)
 VALUES (:'org',:'external','commerce','deny','active',ARRAY[' COMMANDES '],'{}','{" Commandes ":{"level":"view"}}')
 RETURNING id AS order_legacy_deny \gset
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','commerce','READ','contract',:'exact_order'),
 'the same active historical matrix vetoes the exact decision');
SELECT public.assert_throws(format('SELECT public.p6_order_detail(%L,%L,0,%L)',:'org',:'exact_order','consultation'),'42501');
RESET ROLE;
DELETE FROM public.platform_access_grants WHERE id=:'order_legacy_deny';
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','shorten',:'order_grant','Shorten the same order delegation',
 p_ends_at=>statement_timestamp()+interval '10 minutes')->>'revoked_at' IS NULL,'shortening retains the same active order grant');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','extend',:'order_grant','Extend the same order delegation',
 p_ends_at=>statement_timestamp()+interval '15 minutes')->>'revoked_at' IS NULL,'extension remains inside the capped window');
RESET ROLE;
UPDATE public.commercial_documents SET status='ARCHIVED' WHERE id=:'exact_order';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'exact_order'),'42501');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'order_grant','Revoke the same order delegation')
 ->>'revoked_at' IS NOT NULL,'revocation remains available after the order is archived');
RESET ROLE;
UPDATE public.commercial_documents SET status='ISSUED' WHERE id=:'exact_order';
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_throws(format('SELECT public.p6_order_detail(%L,%L,0,%L)',:'org',:'exact_order','consultation'),'42501');
RESET ROLE;
ROLLBACK;
\ir admin-access-delegation-published-order-rollback.sql
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM published_order_delegation_baseline b LEFT JOIN pg_proc p USING (oid)
 WHERE (b.body_hash,b.proacl,b.proowner,b.prosecdef) IS DISTINCT FROM (md5(p.prosrc),p.proacl,p.proowner,p.prosecdef)
),'the rollback restores every prior definition and ACL byte for byte');
\echo ADMIN_ACCESS_DELEGATION_PUBLISHED_ORDER_PASS
