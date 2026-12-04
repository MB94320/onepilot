-- Run within the exact-object integration fixture, with the published-order
-- delegation available and the baseline RLS directory gates represented.
RESET ROLE;
INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
 VALUES ('client','Client',true),('supplier','Fournisseur',true) ON CONFLICT DO NOTHING;
ALTER TABLE public.external_organizations ADD COLUMN legal_name text,
 ADD COLUMN status text, ADD COLUMN email text;
CREATE TABLE public.contacts (
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,external_organization_id uuid NOT NULL,display_name text NOT NULL
);
ALTER TABLE public.external_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.external_organizations,public.contacts TO authenticated;
CREATE POLICY exact_party_fixture_directory ON public.external_organizations FOR SELECT TO authenticated
 USING (public.current_organization_role(organization_id) IN ('tenant_owner','tenant_admin','manager','member')
   AND public.p6one_authorize(organization_id,'commerce','READ','tenant',NULL));
CREATE POLICY exact_party_fixture_contacts ON public.contacts FOR SELECT TO authenticated
 USING (EXISTS (SELECT FROM public.external_organizations party WHERE party.organization_id=contacts.organization_id
   AND party.id=contacts.external_organization_id));

CREATE TEMP TABLE third_party_baseline AS
 SELECT oid,proacl,proowner,prosecdef,md5(prosrc) AS body_hash FROM pg_proc WHERE oid IN (
  'p6one_admin_access_delegation.business_object_contracts()'::regprocedure,
  'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)'::regprocedure,
  'p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)'::regprocedure,
  'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure);
\ir admin-access-delegation-third-party.sql

\set client_party '70000000-0000-4000-8000-000000000910'
\set another_party '70000000-0000-4000-8000-000000000911'
\set archived_party '70000000-0000-4000-8000-000000000912'
\set outside_party '70000000-0000-4000-8000-000000000913'
\set checked_order '70000000-0000-4000-8000-000000000914'
INSERT INTO public.external_organizations(id,organization_id,legal_name,roles,status,email) VALUES
 (:'client_party',:'org','Synthetic client and supplier',ARRAY['client','supplier'],'ACTIVE','private@example.test'),
 (:'another_party',:'org','Synthetic supplier',ARRAY['supplier'],'ACTIVE','private@example.test'),
 (:'archived_party',:'org','Archived synthetic client',ARRAY['client'],'ARCHIVED','private@example.test'),
 (:'outside_party',:'outside','Neighbor synthetic client',ARRAY['client'],'ACTIVE','private@example.test');
INSERT INTO public.contacts VALUES ('70000000-0000-4000-8000-000000000919',:'org',:'client_party','Private synthetic contact');
INSERT INTO public.commercial_documents(id,organization_id,document_type) VALUES (:'checked_order',:'org','order');
INSERT INTO p6one_delivery.order_versions VALUES (:'org',:'checked_order',1,
 '[{"id":"line-1","lot":"A","designation":"Synthetic confirmed line","quantity":"2","unitPrice":"39.00"}]',
 '{"currency":"EUR"}','PUBLISHED',statement_timestamp());

SELECT public.assert_case(
 NOT has_function_privilege('anon','public.p6_commerce_party_summary(uuid,text,uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_delivery.third_party_summary(uuid,text,uuid)','EXECUTE')
 AND NOT EXISTS(SELECT FROM third_party_baseline b JOIN pg_proc f USING (oid)
  WHERE (b.proacl,b.proowner,b.prosecdef) IS DISTINCT FROM (f.proacl,f.proowner,f.prosecdef)),
 'only authenticated can execute the new guarded reader and existing privileges are preserved');
SELECT public.assert_case(p6one_admin_access_delegation.business_object_exists(:'org','active_client',:'client_party')
 AND p6one_admin_access_delegation.business_object_exists(:'org','active_supplier',:'client_party')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','active_client',:'another_party')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','active_client',:'archived_party')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','active_client',:'outside_party'),
 'the common object lookup requires active status, exact tenant, id and relationship');

BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external',
 'client',:'client_party')->'options' @> '[{"scope_key":"client","permission_key":"READ"}]',
 'the existing offer endpoint presents the exact client');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','client',:'another_party'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','client',:'outside_party'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult one exact synthetic client',
 'commerce','READ','client',:'client_party',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS client_grant \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult one exact published order',
 'commerce','READ','contract',:'checked_order',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS party_fixture_order_grant \gset
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'org','client',:'client_party'),'42501');
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(
 public.p6_commerce_party_summary(:'org','client',:'client_party')=
   jsonb_build_object('organizationId',:'org'::uuid,'id',:'client_party'::uuid,'role','client',
                     'legalName','Synthetic client and supplier')
 AND NOT public.p6one_authorize(:'org','commerce','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','commerce','WRITE','client',:'client_party')
 AND NOT EXISTS(SELECT FROM public.external_organizations)
 AND NOT EXISTS(SELECT FROM public.contacts),
 'exact read returns only the summary, with no parent read, write, directory row or contact row');
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'org','supplier',:'client_party'),'42501');
SELECT public.assert_case(public.p6_order_detail(:'org',:'checked_order',0,'consultation')#>>'{lines,0,designation}'='Synthetic confirmed line',
 'published-order delegation still works with the common business-object lock');
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'org','client',:'outside_party'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'outside','client',:'client_party'),'42501');
RESET ROLE;
INSERT INTO public.platform_access_grants (
 organization_id,user_id,module_key,effect,status,starts_at,submodule_keys,permission_matrix
) VALUES (:'org',:'external','Commerce','deny','active',statement_timestamp(),ARRAY['tiers'],
 '{" Organisations & contacts ":{"level":"view"}}');
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'org','client',:'client_party'),'42501');
SELECT public.assert_case(public.p6_order_detail(:'org',:'checked_order',0,'consultation') IS NOT NULL,
 'the Tiers denial cannot deny an independently delegated Order');
RESET ROLE;
DELETE FROM public.platform_access_grants WHERE organization_id=:'org' AND user_id=:'external'
 AND permission_matrix='{" Organisations & contacts ":{"level":"view"}}';
UPDATE public.external_organizations SET status='ARCHIVED' WHERE id=:'client_party';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'org','client',:'client_party'),'42501');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'client_grant',
 'Remove only the synthetic client rule')->>'revoked_at' IS NOT NULL,'a rule can be revoked while the object is archived');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult one exact synthetic supplier',
 'commerce','READ','supplier',:'another_party',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS supplier_grant \gset
RESET ROLE;
UPDATE public.external_organizations SET status='ACTIVE' WHERE id=:'client_party';
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_throws(format('SELECT public.p6_commerce_party_summary(%L,%L,%L)',
 :'org','client',:'client_party'),'42501');
SELECT public.assert_case(public.p6_commerce_party_summary(:'org','supplier',:'another_party')->>'role'='supplier',
 'supplier has the same exact authorization path, independently of the revoked client');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'supplier_grant','Remove only the synthetic supplier rule')->>'revoked_at';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'party_fixture_order_grant','Remove only the synthetic order rule')->>'revoked_at';
RESET ROLE;
COMMIT;

\ir admin-access-delegation-third-party-rollback.sql
SELECT public.assert_case(
 to_regprocedure('public.p6_commerce_party_summary(uuid,text,uuid)') IS NULL
 AND NOT EXISTS(SELECT FROM third_party_baseline b JOIN pg_proc f USING (oid)
 WHERE (b.proacl,b.proowner,b.prosecdef,b.body_hash) IS DISTINCT FROM (f.proacl,f.proowner,f.prosecdef,md5(f.prosrc))),
 'rollback restores existing object catalogue and authority definitions byte for byte');
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE organization_id=:'org'
  AND target_id IN (:'client_grant',:'supplier_grant') AND result='success')=4,
 'rollback preserves both assignment and revocation audit events');
\echo ADMIN_ACCESS_DELEGATION_THIRD_PARTY_PASS
