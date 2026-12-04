-- Run inside Staffing V2 before the existing aggregate and legacy-capacity checks.
RESET ROLE;
CREATE TEMP TABLE exact_object_baseline AS
 SELECT oid,proacl,proowner,prosecdef,md5(prosrc) AS body_hash FROM pg_proc WHERE oid IN (
  'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)'::regprocedure,
  'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'::regprocedure,
  'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)'::regprocedure,
  'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)'::regprocedure,
  'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure);
\ir admin-access-delegation-exact-object.sql

BEGIN;
\set checked_order '70000000-0000-4000-8000-000000000893'
\set checked_draft '70000000-0000-4000-8000-000000000894'
INSERT INTO public.commercial_documents(id,organization_id,document_type)
 VALUES (:'checked_order',:'org','order'),(:'checked_draft',:'org','order');
INSERT INTO p6one_delivery.order_versions
 VALUES (:'org',:'checked_order',1,'[{"id":"line-1","lot":"A","designation":"Synthetic confirmed line",
   "quantity":"2","unitPrice":"39.00","privateCost":33}]','{"currency":"EUR"}','PUBLISHED',statement_timestamp()),
 (:'org',:'checked_draft',1,'[]','{"currency":"EUR"}','DRAFT',NULL);
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM exact_object_baseline b JOIN pg_proc f USING (oid)
 WHERE (b.proacl,b.proowner,b.prosecdef) IS DISTINCT FROM (f.proacl,f.proowner,f.prosecdef)
),'the common object check adds no callable public interface or authority');
SELECT public.assert_case(
 p6one_admin_access_delegation.business_object_exists(:'org','active_project',:'staffing_project')
 AND p6one_admin_access_delegation.business_object_exists(:'org','published_sales_order',:'checked_order')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'outside','active_project',:'staffing_project')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'outside','published_sales_order',:'checked_order')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','unreviewed',:'staffing_project')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','published_sales_order',:'checked_draft')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','active_project',:'checked_order')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','published_sales_order',:'staffing_project'),
 'object type, tenant and active business record are all required');

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'director',
 'resources.staffing',:'staffing_project')->'options' @> '[{"scope_key":"resources.staffing","permission_key":"READ"}]'
 AND public.p6_admin_access_delegation_options_for_object(:'org',:'external',
 'contract',:'checked_order')->'options' @> '[{"scope_key":"contract","permission_key":"READ"}]',
 'the same hosted offer entry point continues to offer both valid object families');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'director','resources.staffing',:'checked_order'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'staffing_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Read one exact published order',
 'commerce','READ','contract',:'checked_order',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS checked_order_grant \gset
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(public.p6one_authorize(:'org','commerce','READ','contract',:'checked_order')
 AND NOT public.p6one_authorize(:'org','commerce','READ','tenant',NULL)
 AND public.p6_order_detail(:'org',:'checked_order',0,'consultation')#>>'{lines,0,designation}'='Synthetic confirmed line'
 AND public.p6_order_detail(:'org',:'checked_order',0,'consultation')::text !~ 'privateCost',
 'the existing business consumer still respects the exact Commerce authority and projection');
SELECT public.assert_throws(format('SELECT public.p6_order_detail(%L,%L,0,%L)',
 :'outside',:'checked_order','consultation'),'42501');

RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE organization_id=:'org' AND id=:'staffing_project';
UPDATE public.commercial_documents SET status='ARCHIVED' WHERE organization_id=:'org' AND id=:'checked_order';
SELECT public.assert_case(p6one_admin_access_delegation.business_object_exists(:'org','project',:'staffing_project')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','active_project',:'staffing_project')
 AND NOT p6one_admin_access_delegation.business_object_exists(:'org','published_sales_order',:'checked_order'),
 'project existence is distinct from active-project and published-order eligibility');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'director',
 'resources.staffing',:'staffing_project')->'options'='[]'::jsonb,'an archived project cannot acquire the Staffing offer');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','contract',:'checked_order'),'42501');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'checked_order_grant',
 'Remove only the archived-order rule')->>'revoked_at' IS NOT NULL,'cleanup remains authorized after archiving');
ROLLBACK;
\echo ADMIN_ACCESS_DELEGATION_EXACT_OBJECT_PASS
