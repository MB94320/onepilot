\set ON_ERROR_STOP on
-- Empty disposable PostgreSQL only. Exact hosted shapes used by the projection.
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_billing_drafts;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_admin_access_delegation;
GRANT USAGE ON SCHEMA public,p6one_billing_drafts TO authenticated;
CREATE TABLE public.commercial_documents(organization_id uuid,id uuid,third_party_id uuid,opportunity_id uuid,
 document_type text,reference text,title text,status text,PRIMARY KEY(organization_id,id));
ALTER TABLE public.commercial_documents ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.commercial_documents TO authenticated;
CREATE TABLE public.external_organizations(organization_id uuid,id uuid,status text,roles text[]);
CREATE TABLE p6one_delivery.order_versions(organization_id uuid,order_id uuid,id uuid,version int,status text,
 published_at timestamptz,totals jsonb,lines jsonb,costing_version_id uuid NOT NULL);
CREATE TABLE p6one_delivery.costing_versions(organization_id uuid,id uuid,currency text);
CREATE TABLE public.project_projects(organization_id uuid,id uuid,opportunity_id uuid,source_type text,
 source_id uuid,source_snapshot jsonb,currency text,archived_at timestamptz);
CREATE TABLE public.canonical_access_grants(organization_id uuid,user_id uuid,module_key text,permission_key text,
 effect text,scope_key text,scope_id uuid,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT '30000000-0000-4000-8000-000000000001'::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT auth.uid()$$;
CREATE FUNCTION public.is_organization_member(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='20000000-0000-4000-8000-000000000001'::uuid
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND $3='READ' AND coalesce($5::text<>current_setting('fixture.refused_id',true),true)
  AND NOT ($2='commerce' AND $4='tenant' AND coalesce(current_setting('fixture.commerce',true),'yes')<>'yes')
$$;
CREATE FUNCTION p6one_delivery.guard(p_tenant uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_id uuid DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql STABLE AS $$BEGIN
 IF public.p6one_authorize(p_tenant,p_module,p_permission,p_scope,p_id) IS NOT TRUE
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
END$$;
CREATE FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $2='read_draft' AND coalesce(current_setting('fixture.billing',true),'yes')='yes'
$$;
CREATE FUNCTION p6one_admin_access_delegation.business_object_veto(uuid,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.p6_commerce_party_visible(uuid,uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND 'client'=ANY($3)
$$;
CREATE FUNCTION pg_temp.ok(value boolean,label text) RETURNS void LANGUAGE plpgsql AS $$BEGIN
 IF value IS NOT TRUE THEN RAISE EXCEPTION 'Failed: %',label; END IF; END$$;
CREATE FUNCTION pg_temp.deny(command text) RETURNS boolean LANGUAGE plpgsql AS $$BEGIN
 EXECUTE command; RETURN false; EXCEPTION WHEN insufficient_privilege THEN RETURN true; END$$;
\set org '20000000-0000-4000-8000-000000000001'
\set outside '20000000-0000-4000-8000-000000000002'
\set client '30000000-0000-4000-8000-000000000001'
\set other_client '30000000-0000-4000-8000-000000000002'
\set order '40000000-0000-4000-8000-000000000001'
\set other_order '40000000-0000-4000-8000-000000000002'
\set no_publication '40000000-0000-4000-8000-000000000003'
\set stale_order '40000000-0000-4000-8000-000000000004'
\set version '50000000-0000-4000-8000-000000000001'
\set cancelled_order '40000000-0000-4000-8000-000000000005'
\set drifted_order '40000000-0000-4000-8000-000000000006'
\set eur_costing '90000000-0000-4000-8000-000000000001'
\set usd_costing '90000000-0000-4000-8000-000000000002'
\set opportunity '60000000-0000-4000-8000-000000000001'
\set project '70000000-0000-4000-8000-000000000001'
INSERT INTO public.external_organizations VALUES(:'org',:'client','ACTIVE',ARRAY['client']),(:'org',:'other_client','ACTIVE',ARRAY['client']);
INSERT INTO public.commercial_documents VALUES
 (:'org',:'order',:'client',:'opportunity','order','ORDER-2026-009','Fixture FAE','PENDING'),
 (:'org',:'other_order',:'other_client',NULL,'order','ORDER-2026-010','Other customer','PENDING'),
 (:'org',:'no_publication',:'client',NULL,'order','ORDER-2026-011','Draft only','PENDING'),
 (:'org',:'stale_order',:'client',NULL,'order','ORDER-2026-012','Latest currency differs','PENDING'),
 (:'org',:'cancelled_order',:'client',NULL,'order','ORDER-2026-013','Cancelled source','CANCELLED'),
 (:'org',:'drifted_order',:'client',NULL,'order','ORDER-2026-014','Project on older version','PENDING');
INSERT INTO p6one_delivery.costing_versions VALUES (:'org',:'eur_costing','EUR'),(:'org',:'usd_costing','USD');
INSERT INTO p6one_delivery.order_versions VALUES
 (:'org',:'order',:'version',1,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}',
  '[{"id":"80000000-0000-4000-8000-000000000001","lot":"Lot recette FAE","designation":"P6ONE fixture","unitPrice":"120","internalCost":"58"},
    {"id":"80000000-0000-4000-8000-000000000002","lot":"Cancelled","status":"CANCELLED"}]',:'eur_costing'),
 (:'org',:'order','50000000-0000-4000-8000-000000000002',2,'DRAFT',NULL,'{"currency":"EUR"}','[]',:'eur_costing'),
 (:'org',:'other_order','50000000-0000-4000-8000-000000000003',1,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}','[]',:'eur_costing'),
 (:'org',:'no_publication','50000000-0000-4000-8000-000000000004',1,'DRAFT',NULL,'{"currency":"EUR"}','[]',:'eur_costing'),
 (:'org',:'stale_order','50000000-0000-4000-8000-000000000005',1,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}','[]',:'eur_costing'),
 (:'org',:'stale_order','50000000-0000-4000-8000-000000000006',2,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}','[]',:'usd_costing'),
 (:'org',:'cancelled_order','50000000-0000-4000-8000-000000000007',1,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}','[]',:'eur_costing'),
 (:'org',:'drifted_order','50000000-0000-4000-8000-000000000008',1,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}','[]',:'eur_costing'),
 (:'org',:'drifted_order','50000000-0000-4000-8000-000000000009',2,'PUBLISHED',statement_timestamp(),'{"currency":"EUR"}','[]',:'eur_costing');
INSERT INTO public.project_projects VALUES
 (:'org',:'project',:'opportunity','opportunity',:'opportunity',jsonb_build_object('third_party_id',:'client','order_version_id',:'version'),'EUR',NULL),
 (:'org','70000000-0000-4000-8000-000000000002',NULL,'manual',NULL,jsonb_build_object('third_party_id',:'client','order_version_id','50000000-0000-4000-8000-000000000008'),'EUR',NULL);
\ir finance-billing-draft-order-source.sql
SET ROLE authenticated;
SET fixture.aal='aal2';
SELECT pg_temp.ok((SELECT count(*)=0 FROM public.commercial_documents),'source table remains hidden under RLS');
SELECT pg_temp.ok((x->'orders')=jsonb_build_array(jsonb_build_object('id',:'order','reference','ORDER-2026-009','title','Fixture FAE',
 'versionId',:'version','projectId',:'project')), 'only authorized client, published version, currency, and project')
 FROM public.p6one_billing_document_order_source(:'org',:'client','EUR') x;
SELECT pg_temp.ok(x#>>'{versions,0,lines,0,unitPrice}'='120' AND x#>'{versions,0,lines,0,internalCost}' IS NULL
 AND jsonb_array_length(x#>'{versions,0,lines}')=1
 AND x#>>'{handover,projectId}'=:'project' AND x#>>'{versions,0,id}'=:'version','exact projected detail')
 FROM public.p6one_billing_document_order_source(:'org',:'client','EUR',:'order') x;
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L,%L)',:'org',:'client','EUR',:'other_order')),'different customer refused');
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L,%L)',:'org',:'client','EUR',:'cancelled_order')),'cancelled order absent in exact lookup');
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L,%L)',:'org',:'client','EUR',:'drifted_order')),'manual project on another published version is not suggested');
SELECT set_config('fixture.refused_id',:'order',false);
SELECT pg_temp.ok(public.p6one_billing_document_order_source(:'org',:'client','EUR')->'orders'='[]','contract veto after listing');
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L,%L)',:'org',:'client','EUR',:'order')),'same contract denied at detail');
SELECT set_config('fixture.refused_id',:'project',false);
SELECT pg_temp.ok(public.p6one_billing_document_order_source(:'org',:'client','EUR')->'orders'='[]','project authority required');
SET fixture.refused_id='none';
SET fixture.commerce='no';
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L)',:'org',:'client','EUR')),'tenant Commerce gate');
SET fixture.commerce='yes';
SET fixture.billing='no';
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L)',:'org',:'client','EUR')),'Finance billing gate');
SET fixture.billing='yes';
SET fixture.aal='aal1';
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L)',:'org',:'client','EUR')),'AAL1 rejected');
SET fixture.aal='aal2';
SELECT pg_temp.ok(pg_temp.deny(format('SELECT public.p6one_billing_document_order_source(%L,%L,%L)',:'outside',:'client','EUR')),'intertenant read rejected');
RESET ROLE;
SELECT pg_temp.ok(NOT has_function_privilege('anon','public.p6one_billing_document_order_source(uuid,uuid,text,uuid)','EXECUTE'),'anonymous ACL closed');
\ir finance-billing-draft-order-source-rollback.sql
SELECT pg_temp.ok((SELECT count(*)=6 FROM public.commercial_documents) AND (SELECT count(*)=9 FROM p6one_delivery.order_versions),'rollback preserves sources');
\echo P6ONE_TEST_PASS published contract selector, isolation, exact current lines and rollback
