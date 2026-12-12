\set ON_ERROR_STOP on
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;
CREATE FUNCTION p6one_session_read.require_active(p_self boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN auth.jwt()->>'active'='true' THEN auth.uid() END
$$;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text);
GRANT SELECT ON public.organization_members TO authenticated;
CREATE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT role FROM public.organization_members WHERE organization_id=org AND user_id=auth.uid()
$$;
CREATE FUNCTION public.is_organization_member(org uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.current_organization_role(org) IS NOT NULL
$$;
CREATE FUNCTION public.p6one_authorize(org uuid,module text,permission text,scope text,reference uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT (module='resources' AND public.is_organization_member(org) AND (
  scope='tenant' AND permission IN ('READ','WRITE') OR scope='tenant' AND permission='ADMIN'
   AND public.current_organization_role(org) IN ('tenant_owner','tenant_admin')
  OR scope='reporting' AND reference=org AND permission='READ'
   AND public.current_organization_role(org) IN ('tenant_owner','tenant_admin')
 )) IS TRUE;
$$;
CREATE FUNCTION public.p6one_authorize(org uuid,module text,permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT (module='resources' AND public.is_organization_member(org) AND (
  permission IN ('READ','WRITE') OR permission='VALIDATE' AND public.current_organization_role(org) IN ('manager','tenant_admin')
  OR permission='APPROVE' AND public.current_organization_role(org)='tenant_admin'
 )) IS TRUE;
$$;
CREATE TABLE public.hr_employees(id uuid PRIMARY KEY,organization_id uuid,user_id uuid,manager_employee_id uuid,is_active boolean NOT NULL DEFAULT true);
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_hr_self_read ON public.hr_employees FOR SELECT TO authenticated USING(user_id=auth.uid());
GRANT SELECT ON public.hr_employees TO authenticated;
CREATE FUNCTION public.current_hr_employee_id(org uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT e.id FROM public.hr_employees e WHERE e.organization_id=org AND e.user_id=auth.uid() AND e.is_active LIMIT 1
$$;
CREATE TABLE public.hr_audit_logs(organization_id uuid,employee_id uuid,entity_type text,entity_id uuid,action text,old_values jsonb,new_values jsonb,performed_by uuid,performed_at timestamptz,metadata jsonb);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid);
CREATE TABLE public.hr_skill_catalog(id uuid PRIMARY KEY,organization_id uuid);
CREATE TABLE public.project_actions(id uuid PRIMARY KEY,organization_id uuid,project_id uuid);
GRANT SELECT ON public.project_projects,public.project_actions,public.hr_skill_catalog TO authenticated;
ALTER TABLE public.project_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_action_visible ON public.project_actions FOR SELECT TO authenticated
 USING(id='eeee0001-eeee-4eee-8eee-eeeeeeeeeeee' AND public.is_organization_member(organization_id));
CREATE TABLE public.hr_review_cycles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL,
 name text NOT NULL,
 review_type text NOT NULL DEFAULT 'annual'::text,
 period_start date,
 period_end date,
 status text NOT NULL DEFAULT 'draft'::text,
 created_by uuid,
 updated_by uuid,
 created_at timestamp with time zone NOT NULL DEFAULT now(),
 updated_at timestamp with time zone NOT NULL DEFAULT now(),
 archived_at timestamp with time zone
);
CREATE TABLE public.hr_review_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL,
 cycle_id uuid,
 employee_id uuid NOT NULL,
 manager_employee_id uuid,
 status text NOT NULL DEFAULT 'not_started'::text,
 objective_count integer NOT NULL DEFAULT 0,
 completed_objective_count integer NOT NULL DEFAULT 0,
 global_rating numeric(4,2),
 employee_comment text,
 manager_comment text,
 created_by uuid,
 updated_by uuid,
 created_at timestamp with time zone NOT NULL DEFAULT now(),
 updated_at timestamp with time zone NOT NULL DEFAULT now(),
 archived_at timestamp with time zone,
 review_details jsonb NOT NULL DEFAULT '{}'::jsonb,
 review_year integer NOT NULL DEFAULT (EXTRACT(year FROM CURRENT_DATE))::integer,
 interview_date date,
 employee_validated_at timestamp with time zone,
 sent_to_manager_at timestamp with time zone,
 manager_validated_at timestamp with time zone,
 hr_validated_at timestamp with time zone,
 completed_at timestamp with time zone
);
CREATE UNIQUE INDEX ux_hr_review_items_active_employee_year ON public.hr_review_items(organization_id,employee_id,review_year) WHERE archived_at IS NULL;
ALTER TABLE public.hr_review_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_review_cycles ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.hr_review_items,public.hr_review_cycles TO authenticated,anon;
INSERT INTO public.organization_members VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','member'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','manager'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','tenant_admin'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','44444444-4444-4444-8444-444444444444','tenant_admin');
INSERT INTO public.hr_employees VALUES
 ('aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222',NULL,true);
INSERT INTO public.project_projects VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
INSERT INTO public.project_actions VALUES
 ('eeee0001-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'),
 ('eeee0002-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');

\if :{?test_review_audit_entity_types}
ALTER TABLE public.hr_audit_logs ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK (((entity_type = ANY (ARRAY['employee'::text, 'contract'::text, 'time_activity'::text, 'skill_assessment'::text, 'hr_reference'::text])) OR (entity_type = 'recruitment'::text) OR (entity_type = 'onboarding'::text)));
INSERT INTO public.hr_audit_logs(entity_type) VALUES('employee');
\endif
\ir sirh-review-governed.sql
CREATE FUNCTION public.fixture_assert(value boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
 BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'fixture failed: %',label; END IF; END
$$;
CREATE FUNCTION public.fixture_refused(query text, expected text DEFAULT '42501') RETURNS boolean LANGUAGE plpgsql AS $$
 BEGIN EXECUTE query; RETURN false; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE=expected; END
$$;
CREATE FUNCTION public.fixture_goal(a uuid) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('id','dddddddd-dddd-4ddd-8ddd-dddddddddddd','kind','objective','title','Objectif synthétique',
 'expected_result','Résultat vérifiable','indicator','écarts','target_value',0,'unit','écart','start_date','',
 'due_date','','owner_employee_id','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','project_id','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
 'skill_id',NULL,'action_id',a,'method',NULL)
$$;
CREATE FUNCTION public.fixture_save_review(next_status text, action uuid DEFAULT 'eeee0001-eeee-4eee-8eee-eeeeeeeeeeee')
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE version timestamptz; patch jsonb;
BEGIN
 SELECT updated_at INTO version FROM public.hr_review_items WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 patch:=jsonb_build_object('status',next_status);
 IF next_status='in_progress' THEN
  patch:=patch||jsonb_build_object('employee_id','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'review_year',extract(year FROM current_date)::integer,'objective_count',1,'interview_date',current_date,
   'review_details',jsonb_build_object('structured_goals',jsonb_build_array(public.fixture_goal(action))));
 ELSIF next_status='manager_approved' THEN
  patch:=patch||jsonb_build_object('completed_objective_count',0,'manager_comment','Évaluation indépendante','global_rating',4);
 END IF;
 RETURN public.p6one_hr_save_review('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc',version,patch);
END
$$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal1","active":"true"}',false);
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('in_progress')$$),'AAL1 denied');
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal2","active":"false"}',false);
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('in_progress')$$),'inactive session denied');
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal2","active":"true"}',false);
\if :{?test_review_audit_entity_types}
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('in_progress')$$,'23514'),'real audit constraint reproduces 23514 on annual preparation');
RESET ROLE;
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_review_items),'failed audit rolls back item');
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_review_cycles),'failed audit rolls back yearly cycle');
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.hr_audit_logs WHERE entity_type='employee'),'existing audit survives failed review');
\ir sirh-review-audit-entity-types.sql
SELECT public.fixture_assert(public.fixture_refused($$INSERT INTO public.hr_audit_logs(entity_type) VALUES('other_unapproved_type')$$,'23514'),'unapproved audit type remains blocked');
SET ROLE authenticated;
\endif
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('in_progress','eeee0002-eeee-4eee-8eee-eeeeeeeeeeee')$$),'hidden Action reference respects invoker RLS');
SELECT public.fixture_assert(public.fixture_save_review('in_progress')='cccccccc-cccc-4ccc-8ccc-cccccccccccc','self creates annual preparation');
SELECT public.fixture_assert((SELECT review_details#>>'{structured_goals,0,action_id}'='eeee0001-eeee-4eee-8eee-eeeeeeeeeeee'
 AND review_details#>>'{structured_goals,0,target_value}'='0' AND objective_count=1 FROM public.hr_review_items),'exact objectives and Action are stored');
SELECT public.fixture_assert(public.fixture_save_review('sent_to_manager')='cccccccc-cccc-4ccc-8ccc-cccccccccccc','author submits');
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('manager_approved')$$),'author cannot approve own review');
SELECT set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","aal":"aal2","active":"true"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_employees WHERE id='aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'manager cannot read the raw HR subject');
SELECT public.fixture_assert(public.fixture_save_review('manager_approved')='cccccccc-cccc-4ccc-8ccc-cccccccccccc','manager validates independent assessment');
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('hr_provisional')$$),'manager cannot self-complete HR step');
SELECT set_config('request.jwt.claims','{"sub":"44444444-4444-4444-8444-444444444444","aal":"aal2","active":"true"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_review_items),'other tenant cannot read');
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save_review('hr_provisional')$$),'other tenant cannot edit');
SELECT set_config('request.jwt.claims','{"sub":"33333333-3333-4333-8333-333333333333","aal":"aal2","active":"true"}',false);
SELECT public.fixture_assert(public.fixture_save_review('hr_provisional')='cccccccc-cccc-4ccc-8ccc-cccccccccccc','distinct HR validates');
SELECT public.fixture_assert(public.fixture_save_review('completed')='cccccccc-cccc-4ccc-8ccc-cccccccccccc','HR closes dated review');
SELECT public.fixture_assert((SELECT status='completed' AND employee_validated_at IS NOT NULL AND manager_validated_at IS NOT NULL
 AND hr_validated_at IS NOT NULL AND completed_at IS NOT NULL AND completed_objective_count=0 FROM public.hr_review_items),'final proof dates and explicit zero retained');
WITH denied AS (DELETE FROM public.hr_review_items RETURNING 1)
SELECT public.fixture_assert(count(*)=0,'no delete policy added') FROM denied;
RESET ROLE;
SELECT public.fixture_assert((SELECT count(*)=5 AND count(DISTINCT performed_by)=3
 FROM public.hr_audit_logs WHERE entity_type='review' AND entity_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'),'five mutations and three distinct audited actors');
SELECT 'RH_REVIEW_GOVERNED_PG17_PASS';
\ir sirh-review-governed-rollback.sql
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.hr_review_items WHERE status='completed'),'rollback preserves the completed review');
SELECT public.fixture_assert((SELECT count(*)=5 FROM public.hr_audit_logs WHERE entity_type='review'),'rollback preserves audit');
SELECT public.fixture_assert((SELECT count(*)=0 FROM pg_policy WHERE polrelid IN ('public.hr_review_items'::regclass,'public.hr_review_cycles'::regclass)),'rollback restores closed RLS');
SELECT 'RH_REVIEW_GOVERNED_ROLLBACK_PASS';
\if :{?test_review_audit_entity_types}
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.hr_audit_logs WHERE entity_type='review_cycle'),'annual cycle audit accepted');
SELECT public.fixture_assert((SELECT count(*)=5 FROM public.hr_audit_logs WHERE entity_type='review'),'review and decisions audited');
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.hr_audit_logs WHERE entity_type='employee'),'previous audit type preserved');
SELECT 'RH_REVIEW_AUDIT_ENTITY_TYPES_PG17_PASS';
\ir sirh-review-audit-entity-types-rollback.sql
SELECT public.fixture_assert((SELECT count(*)=7 FROM public.hr_audit_logs),'rollback preserves old and new audit events');
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.hr_review_items WHERE status='completed'),'rollback preserves the completed review');
SELECT public.fixture_assert(public.fixture_refused($$INSERT INTO public.hr_audit_logs(entity_type) VALUES('review')$$,'23514'),'rollback closes future review audits');
SELECT public.fixture_assert(public.fixture_refused($$INSERT INTO public.hr_audit_logs(entity_type) VALUES('review_cycle')$$,'23514'),'rollback closes future review cycle audits');
INSERT INTO public.hr_audit_logs(entity_type) VALUES('onboarding');
SELECT public.fixture_assert((SELECT NOT convalidated FROM pg_constraint WHERE conrelid='public.hr_audit_logs'::regclass
 AND conname='hr_audit_logs_entity_type_check'),'review history deliberately preserved under previous NOT VALID check');
SELECT 'RH_REVIEW_AUDIT_ENTITY_TYPES_ROLLBACK_PASS';
\endif
