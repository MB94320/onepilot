-- Runs inside the live-equivalent canonical delegation chain, with authenticated fixtures.
RESET ROLE;
ALTER TABLE auth.users ADD PRIMARY KEY(id);
ALTER TABLE public.project_projects ADD PRIMARY KEY(id),
 ADD COLUMN IF NOT EXISTS code text,ADD COLUMN IF NOT EXISTS status text,
 ADD COLUMN IF NOT EXISTS start_date date,ADD COLUMN IF NOT EXISTS end_date date,
 ADD COLUMN IF NOT EXISTS source_id uuid,
 ADD COLUMN IF NOT EXISTS project_manager_employee_id uuid,ADD COLUMN IF NOT EXISTS sponsor_employee_id uuid;
ALTER TABLE public.project_actions ADD COLUMN IF NOT EXISTS project_id uuid,ADD COLUMN IF NOT EXISTS archived_at timestamptz,
 ADD COLUMN IF NOT EXISTS code text,ADD COLUMN IF NOT EXISTS title text,ADD COLUMN IF NOT EXISTS status text;
ALTER TABLE public.project_risks ADD COLUMN IF NOT EXISTS project_id uuid,ADD COLUMN IF NOT EXISTS archived_at timestamptz,
 ADD COLUMN IF NOT EXISTS code text,ADD COLUMN IF NOT EXISTS title text,ADD COLUMN IF NOT EXISTS status text;
ALTER TABLE public.project_tasks ADD COLUMN IF NOT EXISTS archived_at timestamptz,ADD COLUMN IF NOT EXISTS code text,
 ADD COLUMN IF NOT EXISTS wbs_code text,ADD COLUMN IF NOT EXISTS name text,ADD COLUMN IF NOT EXISTS start_date date,
 ADD COLUMN IF NOT EXISTS due_date date,ADD COLUMN IF NOT EXISTS planned_hours numeric,ADD COLUMN IF NOT EXISTS assignee_employee_id uuid;
CREATE TABLE public.hr_employees(id uuid PRIMARY KEY,organization_id uuid,first_name text,last_name text,is_active boolean);
CREATE TABLE public.project_staffing_assignments(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,employee_id uuid,assignment_status text);
ALTER TABLE public.platform_document_catalog ADD PRIMARY KEY(id),ALTER COLUMN id SET DEFAULT gen_random_uuid(),
 ADD COLUMN IF NOT EXISTS code text,ADD COLUMN IF NOT EXISTS title text,ADD COLUMN IF NOT EXISTS module_key text,
 ADD COLUMN IF NOT EXISTS phase text,ADD COLUMN IF NOT EXISTS category text,ADD COLUMN IF NOT EXISTS file_format text,
 ADD COLUMN IF NOT EXISTS version text,ADD COLUMN IF NOT EXISTS status text,ADD COLUMN IF NOT EXISTS source_reference text,
 ADD COLUMN IF NOT EXISTS tags text[],ADD COLUMN IF NOT EXISTS updated_at timestamptz;
ALTER TABLE public.document_versions ADD PRIMARY KEY(id),ALTER COLUMN id SET DEFAULT gen_random_uuid(),
 ADD COLUMN IF NOT EXISTS version_number integer,ADD COLUMN IF NOT EXISTS metadata jsonb,ADD COLUMN IF NOT EXISTS classification text,
 ADD COLUMN IF NOT EXISTS status text;
CREATE SCHEMA p6one_delivery;
GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;
CREATE TABLE p6one_delivery.commands(organization_id uuid,actor_id uuid,request_id uuid,operation text,payload jsonb,result jsonb,
 PRIMARY KEY(organization_id,actor_id,request_id));
CREATE TABLE p6one_delivery.gate_reviews(id uuid,organization_id uuid,target_type text,target_id uuid,
 template_id uuid,decision text,score numeric,created_at timestamptz,reviewer_id uuid,economic_snapshot jsonb,revision int);
CREATE TABLE p6one_delivery.gate_templates(id uuid,kind text);
CREATE SEQUENCE p6one_delivery.fixture_document_sequence;
-- Numbering and closeout are separate from the authorization boundary under test.
CREATE FUNCTION p6one_delivery.next_number(uuid,text) RETURNS text
LANGUAGE sql AS $$ SELECT 'DOC-FIXTURE-'||nextval('p6one_delivery.fixture_document_sequence'); $$;
CREATE FUNCTION p6one_delivery.project_gate_snapshot(uuid,uuid,text) RETURNS jsonb
LANGUAGE sql AS $$ SELECT '{}'::jsonb; $$;
CREATE FUNCTION p6one_delivery.project_closeout_unresolved(uuid,uuid) RETURNS boolean
LANGUAGE sql AS $$ SELECT false; $$;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE TABLE p6one_admin_invite_claim.membership_module_ceilings(organization_id uuid,user_id uuid,module_keys text[]);
\ir project-governance-delegation-deps.fixture.sql
\ir project-governance-foundation.fixture.sql
\ir project-governance-closeout.fixture.sql
\ir project-governance-people-scope.sql
\ir admin-access-delegation-project-governance.sql

\set writer '20000000-0000-4000-8000-000000000221'
\set director '20000000-0000-4000-8000-000000000222'
\set writer_session '30000000-0000-4000-8000-000000000221'
\set director_session '30000000-0000-4000-8000-000000000222'
\set dossier_project '50000000-0000-4000-8000-000000000221'
\set other_dossier_project '50000000-0000-4000-8000-000000000222'
\set person '60000000-0000-4000-8000-000000000221'
INSERT INTO public.canonical_role_permissions VALUES ('member','projects','WRITE') ON CONFLICT DO NOTHING;
INSERT INTO auth.users(id) VALUES (:'writer'),(:'director');
INSERT INTO auth.sessions VALUES (:'writer_session',:'writer','aal2',NULL),(:'director_session',:'director','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'writer','member','active',statement_timestamp()-interval '1 day'),
 (:'org',:'director','manager','active',statement_timestamp()-interval '1 day');
INSERT INTO public.hr_employees VALUES (:'person',:'org','Synthetic','Person',true);
INSERT INTO public.project_projects(id,organization_id,code,status,project_manager_employee_id)
 VALUES (:'dossier_project',:'org','PRJ-FIXTURE-GOV','active',:'person'),
 (:'other_dossier_project',:'org','PRJ-FIXTURE-OTHER','active',NULL);
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES (:'org',:'writer','projects','READ','project',:'dossier_project','allow',statement_timestamp()-interval '1 day',statement_timestamp()+interval '30 minutes'),
 (:'org',:'director','projects','READ','project',:'dossier_project','allow',statement_timestamp()-interval '1 day',NULL);

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'writer','projects.governance',:'dossier_project')->'options'
 @> '[{"module_key":"projects","permission_key":"WRITE","scope_key":"projects.governance"}]'::jsonb,'writer offer from exact Projects READ');
SELECT public.assert_case(jsonb_array_length(public.p6_admin_access_delegation_options_for_object(:'org',:'writer','projects.governance',:'other_dossier_project')->'options')=0,
 'no write offer on a sibling with no exact recipient READ');
SELECT public.assert_case(NOT (public.p6_admin_access_delegation_options_for_object(:'org',:'writer','projects.governance',:'dossier_project')->'options'
 @> '[{"permission_key":"APPROVE"}]'::jsonb),'ordinary writer cannot be assigned approval');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'writer','Scope cannot outlive exact recipient read','projects','WRITE','projects.governance',:'dossier_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Assign exact governance editing','projects','WRITE','projects.governance',:'dossier_project',
 p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS write_grant \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Assign exact governance approval','projects','APPROVE','projects.governance',:'dossier_project',
 p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS approval_grant \gset

SET fixture.uid = :'writer';
SET fixture.session = :'writer_session';
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'dossier_project')->>'canWrite')::boolean
 AND NOT (public.p6_project_record_detail(:'org',:'dossier_project')->>'canApprove')::boolean
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'dossier_project'),
 'the record editor has no general Projects WRITE or approval');
SET fixture.aal='aal1';
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'dossier_project')->>'canWrite')::boolean,'scoped editor requires AAL2');
SET fixture.aal='aal2';
SELECT public.p6_project_record_command(:'org','CREATE_PROJECT_RECORD',gen_random_uuid(),:'dossier_project',
 jsonb_build_object('kind','KOM','content',jsonb_build_object('title','Synthetic first meeting','date','2026-12-01',
   'objectives','Scope demonstration','decisions','Continue QA','participants',jsonb_build_array(:'person'))),'Governance scoped creation')->>'id' AS record_id \gset
SELECT public.assert_throws(format('SELECT public.p6_project_record_command(%L,%L,gen_random_uuid(),%L,%L,%L)',
 :'org','VALIDATE_PROJECT_RECORD',:'record_id','{"revision":1}','Writer cannot validate'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_project_record_command(%L,%L,gen_random_uuid(),%L,%L,%L)',
 :'outside','CREATE_PROJECT_RECORD',:'dossier_project','{"kind":"RETEX","content":{}}','Foreign tenant remains closed'),'42501');

SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'dossier_project')->>'canApprove')::boolean
 AND NOT (public.p6_project_record_detail(:'org',:'dossier_project')->>'canWrite')::boolean
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'dossier_project'),
 'approval does not grant editing or general project approval');
SELECT public.assert_case(public.p6_project_record_command(:'org','VALIDATE_PROJECT_RECORD',gen_random_uuid(),:'record_id',
 '{"revision":1}'::jsonb,'Distinct director validates exact record')->>'id'=:'record_id','real governance workflow confirms exact version');
SELECT public.assert_case(public.p6_project_record_detail(:'org',:'dossier_project')->'versions'->0->>'status'='VALIDATED','persistent validation read back');
RESET ROLE;

INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'writer','projects','WRITE','project',:'dossier_project','deny',statement_timestamp());
SET ROLE authenticated;
SET fixture.uid = :'writer';
SET fixture.session = :'writer_session';
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'dossier_project')->>'canWrite')::boolean,'explicit project object deny defeats submodule');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'write_grant','Revoke exact record editing')->>'revoked_at' IS NOT NULL;
SELECT public.p6_admin_access_delegation(:'org','revoke',:'approval_grant','Revoke exact record approval')->>'revoked_at' IS NOT NULL;
RESET ROLE;
\ir admin-access-delegation-project-governance-rollback.sql
SELECT public.assert_case(EXISTS(SELECT FROM p6one_delivery.project_governance_versions WHERE id=:'record_id' AND status='VALIDATED')
 AND (SELECT count(*) FROM public.canonical_access_grants WHERE id IN (:'write_grant',:'approval_grant') AND revoked_at IS NOT NULL)=2,
 'rollback restored contracts and preserved both revoked grants and the validated record');
\echo ADMIN_ACCESS_DELEGATION_PROJECT_GOVERNANCE_ISOLATED_PASS
