\set ON_ERROR_STOP on
-- Run in PostgreSQL 17 with the original lifecycle fixture through its final grant
-- and with the legacy catalogue definitions pinned in the migration.
\ir :lifecycle_fixture
SET check_function_bodies=off;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE SCHEMA p6one_commercial;
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,fr_label text,resource_bound boolean);
CREATE TABLE public.canonical_module_registry (module_key text PRIMARY KEY,active boolean);
CREATE TABLE public.canonical_permission_registry (permission_key text PRIMARY KEY);
CREATE TABLE public.organization_members (organization_id uuid,user_id uuid,role text);
CREATE TABLE public.canonical_role_permissions (role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_access_grants (
 id uuid DEFAULT gen_random_uuid(), organization_id uuid, user_id uuid, created_by uuid,
 module_key text,permission_key text,scope_key text,scope_id uuid,effect text,
 starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.platform_access_grants (
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,
 suspended_at timestamptz,archived_at timestamptz,starts_at timestamptz,ends_at timestamptz,
 submodule_keys text[],action_keys text[]);
CREATE TABLE public.project_projects (id uuid,organization_id uuid,source_snapshot jsonb,archived_at timestamptz);
CREATE TABLE public.commercial_documents (id uuid,organization_id uuid,third_party_id uuid,document_type text);
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
CREATE FUNCTION p6one_admin_access_delegation.billing_bl_review_finance_veto(uuid,uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$SELECT current_setting('fixture.finance_veto',true)='yes'$$;
CREATE FUNCTION p6one_admin_access_delegation.approval_membership(uuid,uuid,uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$SELECT current_setting('fixture.unbound',true) IS DISTINCT FROM 'yes'$$;
CREATE FUNCTION p6one_commercial.feature_entitled(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND ($3<>'SHARE' OR current_setting('fixture.share',true)='yes')
  AND ($2<>'projects' OR current_setting('fixture.project',true)=$5::text)
  AND ($4<>'finance.billing' OR $3<>'APPROVE' OR EXISTS (
   SELECT FROM public.canonical_access_grants g WHERE g.organization_id=$1 AND g.user_id=auth.uid()
    AND g.module_key=$2 AND g.permission_key=$3 AND g.scope_key=$4 AND g.scope_id=$5 AND g.effect='allow'
    AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()))
$$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.billing_ordinary',true)='yes'
$$;
-- Every reference in the exact catalogue definitions must also exist at CREATE
-- time, including branches outside the synthetic billing object exercised here.
CREATE SCHEMA IF NOT EXISTS p6one_demo_ged;
CREATE FUNCTION p6one_demo_ged.managed_version_path(uuid,uuid,uuid) RETURNS text
LANGUAGE sql STABLE AS $$SELECT NULL::text$$;
CREATE FUNCTION p6one_demo_ged.managed_version_veto(uuid,uuid,uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION p6one_billing_drafts.bl_evidence_review_version(uuid,uuid) RETURNS TABLE(document_id uuid,pending boolean)
LANGUAGE sql STABLE AS $$SELECT NULL::uuid,false WHERE false$$;
CREATE TABLE public.hr_employees (id uuid,organization_id uuid,user_id uuid,is_active boolean,manager_employee_id uuid);
CREATE TABLE public.project_portfolios (id uuid,organization_id uuid,status text);
CREATE TABLE public.project_work_packages (id uuid,organization_id uuid,project_id uuid,status text);
CREATE TABLE p6one_delivery.order_versions (organization_id uuid,order_id uuid,status text,version integer,published_at timestamptz,lines jsonb);
ALTER TABLE public.external_organizations ADD COLUMN status text DEFAULT 'ACTIVE';
ALTER TABLE public.commercial_documents ADD COLUMN status text;
ALTER TABLE public.platform_access_grants ADD COLUMN permission_matrix jsonb,ADD COLUMN access_level text;
\ir :live_catalog
SET check_function_bodies=on;
\ir finance-billing-visa-authority.sql
\set visa_document '40000000-0000-4000-8000-000000000033'
\set visa_project '40000000-0000-4000-8000-000000000034'
\set issuer '30000000-0000-4000-8000-000000000001'
\set reviewer '30000000-0000-4000-8000-000000000002'
INSERT INTO public.project_projects VALUES(:'visa_project',:'org','{"third_party_id":"50000000-0000-4000-8000-000000000001"}',NULL);
INSERT INTO p6one_billing_drafts.issued_references(organization_id,reference,document_type,draft_id,draft_version) VALUES
 (:'org','BL-2026-033','bl',:'visa_document',2);
INSERT INTO p6one_billing_drafts.issued_snapshots(organization_id,reference,snapshot) VALUES
 (:'org','BL-2026-033',jsonb_build_object('clientId','50000000-0000-4000-8000-000000000001','customerName','Test Customer',
  'currency','EUR','privateObservation','read must not project this',
  'lines',jsonb_build_array(jsonb_build_object('lineNumber',1,'projectId',:'visa_project','projectCode','PRJ-2026-034',
   'description','Synthetic review line','quantity','1','totalCents',12000))));
INSERT INTO public.finance_billing_document_drafts VALUES(:'org',:'visa_document',:'issuer');
SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.scope='yes';
SET fixture.approver='yes';
SET fixture.finance_veto='no';
SET fixture.actor=:'reviewer';
SET fixture.project=:'visa_project';
SELECT pg_temp.ok(public.p6one_billing_document_visa_queue(:'org','bl')='[]','no queue without exact visa');
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L)', :'org',:'visa_document'),'42501'),
 'staff role is no substitute for exact visa authority');
RESET ROLE;
INSERT INTO canonical_access_grants(organization_id,user_id,created_by,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at) VALUES
 (:'org',:'reviewer',:'issuer','finance','APPROVE','finance.billing',:'visa_document','allow',now()-interval '1 minutes',now()+interval '20 minutes'),
 (:'org',:'issuer',:'reviewer','finance','APPROVE','finance.billing',:'visa_document','allow',now()-interval '1 minutes',now()+interval '20 minutes');
SET ROLE authenticated;
SELECT pg_temp.ok(q=jsonb_build_array(jsonb_build_object('id',:'visa_document','reference','BL-2026-033','version',2)),
 'only the exact issued BL appears in the queue') FROM public.p6one_billing_document_visa_queue(:'org','bl') q;
SELECT pg_temp.ok(p->'available'='["visa"]' AND p#>>'{preview,lines,0,totalCents}'='12000'
 AND p#>>'{preview,privateObservation}' IS NULL,'narrow quote of exact issued document and only visa command')
 FROM public.p6one_billing_document_lifecycle(:'org',:'visa_document') p;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L)',:'org',:'ready_bl'),'42501'),'another BL denied');
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_lifecycle(%L,%L,%L,gen_random_uuid(),%L,%L)',
 :'org',:'visa_document','sign','no proof','no action'),'42501'),'visa does not permit signature');
SET fixture.aal='aal1';
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_document_visa_queue(%L,%L)',:'org','bl'),'42501'),'AAL1 denied');
SET fixture.aal='aal2';
SET fixture.finance_veto='yes';
SELECT pg_temp.ok(public.p6one_billing_document_visa_queue(:'org','bl')='[]','legacy read veto preserved');
SET fixture.finance_veto='no';
SET fixture.project='00000000-0000-0000-0000-000000000000';
SELECT pg_temp.ok(public.p6one_billing_document_visa_queue(:'org','bl')='[]','foreign or inaccessible project denied');
SET fixture.project=:'visa_project';
SET fixture.actor=:'issuer';
SELECT pg_temp.ok(public.p6one_billing_document_visa_queue(:'org','bl')='[]','document author cannot approve');
SET fixture.actor=:'reviewer';
SELECT pg_temp.ok(p->>'action'='visa' AND p->>'version'='2','independent visa stored for frozen version')
 FROM public.p6one_billing_document_lifecycle(:'org',:'visa_document','visa',:'visa_key','LOCAL-QA','Fixture accepted') p;
SELECT pg_temp.ok(p->>'action'='visa','idempotent exact replay')
 FROM public.p6one_billing_document_lifecycle(:'org',:'visa_document','visa',:'visa_key','LOCAL-QA','Fixture accepted') p;
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=now();
SET ROLE authenticated;
SELECT pg_temp.ok(public.p6one_billing_document_visa_queue(:'org','bl')='[]','revocation withdraws queue');
SET fixture.billing_ordinary='yes';
SELECT pg_temp.ok(p->>'action'='sign','authorized ordinary actor can sign')
 FROM public.p6one_billing_document_lifecycle(:'org',:'visa_document','sign',gen_random_uuid(),'TEST-SIGN','Fixture signature only') p;
SET fixture.share='yes';
SELECT pg_temp.ok(p->>'action'='transmit','authorized ordinary actor can record dispatch')
 FROM public.p6one_billing_document_lifecycle(:'org',:'visa_document','transmit',gen_random_uuid(),'TEST-DISPATCH','Fixture dispatch only') p;
RESET ROLE;
\ir finance-billing-visa-authority-rollback.sql
SELECT pg_temp.ok(md5(pg_get_functiondef('public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text)'::regprocedure))='5a165ec2d9843b3d82a07d8523cd9d0f'
 AND (SELECT count(*)=3 FROM public.canonical_audit_events WHERE action_key IN ('billing_document.visa','billing_document.sign','billing_document.transmit')),
 'rollback restores the exact former contract and preserves the three attestations');
SELECT 'FINANCE_BILLING_EXACT_VISA_AUTHORITY_OK';
