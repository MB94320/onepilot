\set ON_ERROR_STOP on
-- Load the fixture prefix from founder-v51-canonical-authority.test.pg.sql
-- (through its first migration include), then the two exact original LOT6B functions.
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY, resource_bound boolean);
INSERT INTO public.canonical_scope_registry VALUES ('contract',true);
ALTER TABLE public.commercial_documents ADD COLUMN status text DEFAULT 'ISSUED';
ALTER TABLE public.commercial_documents ENABLE ROW LEVEL SECURITY;

CREATE SCHEMA p6one_admin_invite_claim;
CREATE TABLE p6one_admin_invite_claim.membership_module_ceilings (
 organization_id uuid,user_id uuid,module_keys text[]
);
-- The runner loads the exact invitation ceiling predicate.
\ir order-consultation-ceiling.sql

ALTER TABLE p6one_delivery.order_versions ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;
\ir commerce-order-object-consultation.sql

INSERT INTO public.canonical_role_permissions VALUES ('member','commerce','READ');
INSERT INTO public.platform_plan_versions VALUES ('40000000-0000-4000-8000-000000000001',2);
INSERT INTO public.canonical_plan_entitlements VALUES ('40000000-0000-4000-8000-000000000001','module.commerce',true);
INSERT INTO public.commercial_documents(id,organization_id,document_type)
 SELECT ('70000000-0000-4000-8000-00000000010'||i)::uuid,
   'd3600000-0000-4000-8002-000000000000',CASE WHEN i=3 THEN 'quote' ELSE 'order' END
 FROM generate_series(1,4) i;
INSERT INTO public.canonical_access_grants VALUES
 ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002','commerce','READ','contract','70000000-0000-4000-8000-000000000101','allow',now(),NULL,NULL),
 ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002','commerce','READ','contract','70000000-0000-4000-8000-000000000103','allow',now(),NULL,NULL),
 ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002','commerce','READ','contract','70000000-0000-4000-8000-000000000104','allow',now(),NULL,NULL);
INSERT INTO p6one_delivery.order_versions(organization_id,order_id,version,lines,totals,status,published_at)
 SELECT 'd3600000-0000-4000-8002-000000000000','70000000-0000-4000-8000-000000000101',i,
   jsonb_build_array(jsonb_build_object('id','line-'||i,'lot','A','designation','Published fixture',
    'quantity','2','unitPrice','19.99','quoteLineId','unexposed','comment','unexposed')),
   '{"currency":"EUR","saleMinor":3998,"costMinor":2000}'::jsonb,
   CASE WHEN i=3 THEN 'DRAFT' ELSE 'PUBLISHED' END,CASE WHEN i<3 THEN now() END
 FROM generate_series(1,3) i;

DO $acl$
BEGIN
 IF has_function_privilege('anon','public.p6_order_detail(uuid,uuid,integer,text)','EXECUTE')
   OR has_function_privilege('service_role','public.p6_order_detail(uuid,uuid,integer,text)','EXECUTE')
   OR NOT has_function_privilege('authenticated','public.p6_order_detail(uuid,uuid,integer,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Projection ACL diverged'; END IF;
END
$acl$;
SET fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid='20000000-0000-4000-8000-000000000002';
SET fixture.session='30000000-0000-4000-8000-000000000002';
SET fixture.aal='aal2';
SET ROLE authenticated;
DO $cases$
DECLARE
 tenant constant uuid:='d3600000-0000-4000-8002-000000000000';
 exact_order constant uuid:='70000000-0000-4000-8000-000000000101';
 foreign_tenant constant uuid:='d3600000-0000-4000-8003-000000000000';
 other_order uuid;
 result jsonb;
BEGIN
 result:=public.p6_order_detail(p_tenant=>tenant,p_order=>exact_order,p_offset=>0,p_projection=>'consultation');
 IF result->>'organizationId'<>tenant::text OR result->>'orderId'<>exact_order::text
  OR result->'publication'->>'version'<>'2' OR result->'lines'->0->>'id'<>'line-2'
  OR (SELECT count(*) FROM jsonb_object_keys(result))<>4
  OR (SELECT count(*) FROM jsonb_object_keys(result->'lines'->0))<>7
  OR result::text ~ 'quoteLineId|costMinor|comment|title|reference|saleMinor'
 THEN RAISE EXCEPTION 'Unexpected projection %',result; END IF;
 FOREACH other_order IN ARRAY ARRAY[
  '70000000-0000-4000-8000-000000000102','70000000-0000-4000-8000-000000000103',
  '70000000-0000-4000-8000-000000000104','70000000-0000-4000-8000-000000000003']::uuid[]
 LOOP
  BEGIN
   PERFORM public.p6_order_detail(tenant,other_order,0,'consultation');
   RAISE EXCEPTION 'Non-consultable order was returned';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 BEGIN
  PERFORM public.p6_order_detail(foreign_tenant,exact_order,0,'consultation');
  RAISE EXCEPTION 'Foreign tenant was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_order_detail(tenant,exact_order,0,'detail');
  RAISE EXCEPTION 'Management projection was allowed';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END
$cases$;
RESET ROLE;

CREATE FUNCTION public.test_order_consultation_denied() RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $denied$
BEGIN
 PERFORM public.p6_order_detail('d3600000-0000-4000-8002-000000000000','70000000-0000-4000-8000-000000000101',0,'consultation');
 RAISE EXCEPTION 'Expected the projection to be refused';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END
$denied$;

SET ROLE authenticated;
SET fixture.aal='aal1';
SELECT public.test_order_consultation_denied();
SET fixture.aal='aal2';
RESET ROLE;
DELETE FROM public.canonical_role_permissions WHERE (role_key,module_key,permission_key)=('member','commerce','READ');
SET ROLE authenticated;
SELECT public.test_order_consultation_denied();
RESET ROLE;
INSERT INTO public.canonical_role_permissions VALUES ('member','commerce','READ');

INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,effect,status,submodule_keys,action_keys)
 VALUES ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002',
 ' Commerce ',' Deny ','Enabled',ARRAY[' Commandes '],ARRAY[' View ']);
SET ROLE authenticated;
SELECT public.test_order_consultation_denied();
RESET ROLE;
DELETE FROM public.platform_access_grants;
-- No broader level or action key grants view. Only the exact matrix cell denies it.
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,effect,status,submodule_keys,action_keys,permission_matrix)
 VALUES ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002',
 'commerce','deny','active',ARRAY['commandes'],ARRAY[]::text[],'{" Commandes ":{"level":" Edit "}}');
SET ROLE authenticated;
SELECT public.test_order_consultation_denied();
RESET ROLE;
UPDATE public.platform_access_grants SET permission_matrix='{"Commandes":"view"}';
SET ROLE authenticated;
SELECT public.test_order_consultation_denied();
RESET ROLE;
UPDATE public.platform_access_grants SET permission_matrix='{"Devis":{"level":"view"}}';
SET ROLE authenticated;
SELECT public.p6_order_detail('d3600000-0000-4000-8002-000000000000','70000000-0000-4000-8000-000000000101',0,'consultation')->'publication';
RESET ROLE;
DELETE FROM public.platform_access_grants;
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings VALUES
 ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002',ARRAY['projects']);
SET ROLE authenticated;
SELECT public.test_order_consultation_denied();
RESET ROLE;

\ir commerce-order-object-consultation-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6_order_detail(uuid,uuid,integer,text)') IS NOT NULL
  OR to_regprocedure('p6one_delivery.order_consultation(uuid,uuid)') IS NOT NULL
  OR md5((SELECT prosrc FROM pg_proc WHERE oid='public.p6_order_detail(uuid,uuid,integer)'::regprocedure))
    <>'4cb96b84288e8845664642f30e29c669'
  OR md5((SELECT prosrc FROM pg_proc WHERE oid='p6one_delivery.order_detail(uuid,uuid,integer)'::regprocedure))
    <>'71be7a3895a910658c960af0662aa34f'
  OR (SELECT count(*) FROM p6one_delivery.order_versions)<>3
 THEN RAISE EXCEPTION 'Rollback did not preserve the original order service and data'; END IF;
END
$rollback$;
\echo COMMANDES_PROJECTION_OK
