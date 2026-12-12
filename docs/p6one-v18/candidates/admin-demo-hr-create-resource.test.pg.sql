\set ON_ERROR_STOP on
DO $roles$
DECLARE name text;
BEGIN
 FOREACH name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname=name) THEN
   EXECUTE format('CREATE ROLE %I',name);
  END IF;
 END LOOP;
END
$roles$;
CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('iss',current_setting('fixture.iss',true),'aal',current_setting('fixture.aal',true))
$$;
CREATE TABLE public.organizations(id uuid PRIMARY KEY);
INSERT INTO public.organizations VALUES ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
CREATE FUNCTION public.has_organization_role(uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='10000000-0000-4000-8000-000000000001' AND 'admin'=ANY($2) AND auth.uid() IS NOT NULL
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='10000000-0000-4000-8000-000000000001' AND $2='resources' AND $3='WRITE' AND current_setting('fixture.writer',true)='yes'
$$;
CREATE FUNCTION public.generate_hr_employee_number(uuid) RETURNS text LANGUAGE sql VOLATILE AS $$
 SELECT gen_random_uuid()::text
$$;
CREATE TABLE public.hr_sites(id uuid PRIMARY KEY,organization_id uuid NOT NULL,is_active boolean NOT NULL);
CREATE TABLE public.hr_departments(LIKE public.hr_sites);
CREATE TABLE public.hr_jobs(LIKE public.hr_sites);
CREATE TABLE public.hr_functions(LIKE public.hr_sites);
CREATE TABLE public.hr_contract_types(LIKE public.hr_sites);
CREATE TABLE public.hr_work_schedules(LIKE public.hr_sites, schedule_type text,
 monday_hours numeric,tuesday_hours numeric,wednesday_hours numeric,thursday_hours numeric,friday_hours numeric,saturday_hours numeric,sunday_hours numeric);
CREATE TABLE public.hr_employer_charge_profiles(LIKE public.hr_sites);
INSERT INTO public.hr_sites VALUES('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',true);
CREATE TABLE public.hr_employees(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations,
 employee_number text NOT NULL, title text, first_name text NOT NULL,last_name text NOT NULL,preferred_name text,
 birth_date date,birth_city text,birth_country_code text,professional_email text,personal_email text,
 professional_phone text,personal_phone text,address_line_1 text,address_line_2 text,postal_code text,city text,region text,country_code text,
 site_id uuid REFERENCES hr_sites,department_id uuid,job_id uuid,function_id uuid,manager_employee_id uuid,
 arrival_date date,experience_years numeric,employment_status text,comments text,is_active boolean,
 created_by uuid REFERENCES auth.users,updated_by uuid REFERENCES auth.users,updated_at timestamptz NOT NULL DEFAULT now(),
 site_free_text text,department_free_text text,job_free_text text,function_free_text text
);
CREATE TABLE public.hr_employee_contracts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES organizations,
 employee_id uuid NOT NULL REFERENCES hr_employees,contract_type_id uuid,work_schedule_id uuid,start_date date NOT NULL,end_date date,
 employment_status text,working_time_type text,activity_rate numeric,weekly_hours numeric,annual_working_days integer,daily_working_hours numeric,
 compensation_mode text,annual_gross_salary numeric,employer_charge_profile_id uuid,employer_charge_rate numeric,external_daily_rate numeric,
 external_hourly_rate numeric,external_overhead_rate numeric,probation_start_date date,probation_end_date date,probation_duration_months numeric,
 probation_renewable boolean,notice_duration_months numeric,status text,is_primary boolean,is_active boolean,comments text,
 created_by uuid REFERENCES auth.users,updated_by uuid REFERENCES auth.users,updated_at timestamptz NOT NULL DEFAULT now(),
 cost_currency text CHECK(cost_currency IS NULL OR cost_currency~'^[A-Z]{3}$'),leave_acquisition_start_month integer,
 paid_leave_annual_entitlement numeric,rtt_annual_entitlement numeric,rtt_employer_annual_entitlement numeric,rtt_employee_annual_entitlement numeric,
 leave_prorata_on_arrival boolean,leave_prorata_on_departure boolean,leave_carryover_allowed boolean,maximum_leave_carryover numeric,
 weekly_pattern jsonb,weekly_work_pattern jsonb
);
CREATE TABLE public.fixture_hr_audit(target uuid,table_name text,action text,actor uuid);
CREATE FUNCTION public.fixture_hr_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN INSERT INTO public.fixture_hr_audit VALUES(NEW.id,TG_TABLE_NAME,TG_OP,auth.uid()); RETURN NEW; END
$$;
CREATE TRIGGER trigger_audit_hr_employees AFTER INSERT OR UPDATE ON public.hr_employees FOR EACH ROW EXECUTE FUNCTION public.fixture_hr_audit();
CREATE TRIGGER trigger_audit_hr_employee_contracts AFTER INSERT OR UPDATE ON public.hr_employee_contracts FOR EACH ROW EXECUTE FUNCTION public.fixture_hr_audit();

-- The exact historic deployed function is unchanged and comes from the repository.
\ir ../../../supabase/sql/005_hr_member_create_compensation.sql
DO $windows_checkout$
DECLARE source text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT source FROM pg_proc
 WHERE pronamespace='public'::regnamespace AND proname='create_hr_employee_with_contract';
 EXECUTE replace(source,chr(13),'');
END
$windows_checkout$;
GRANT EXECUTE ON FUNCTION public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.p6one_hr_apply_resource_patch(p_employee uuid, p_contract uuid, p_employee_patch jsonb, p_contract_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
 k text; assignments text; payload jsonb; object_name text; record_id uuid; allowed text[]; affected bigint;
BEGIN
 FOR object_name,payload,record_id IN SELECT 'hr_employees',coalesce(p_employee_patch,'{}'),p_employee
  UNION ALL SELECT 'hr_employee_contracts',coalesce(p_contract_patch,'{}'),p_contract LOOP
  IF jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'RH_INVALID_PATCH'; END IF;
  IF object_name='hr_employees' THEN
   allowed:=ARRAY['title','first_name','last_name','preferred_name','birth_date','birth_city','birth_country_code',
    'professional_email','personal_email','professional_phone','personal_phone','address_line_1','address_line_2','postal_code','city','region','country_code','photo_url',
    'site_id','department_id','job_id','function_id','manager_employee_id','arrival_date','departure_date','experience_years','employment_status','comments',
    'site_free_text','department_free_text','job_free_text','function_free_text'];
  ELSE
   allowed:=ARRAY['contract_type_id','work_schedule_id','start_date','end_date','employment_status','working_time_type','activity_rate','weekly_hours','annual_working_days',
    'annual_gross_salary','employer_charge_rate','probation_start_date','probation_end_date','probation_duration_months','probation_renewable','probation_renewed',
    'notice_duration_months','comments','compensation_mode','employer_charge_profile_id','external_daily_rate','external_hourly_rate','external_overhead_rate','daily_working_hours',
    'leave_acquisition_start_month','paid_leave_annual_entitlement','rtt_annual_entitlement','leave_prorata_on_arrival','leave_prorata_on_departure',
    'leave_carryover_allowed','maximum_leave_carryover','rtt_employer_annual_entitlement','rtt_employee_annual_entitlement','paid_leave_annual_days','rtt_employee_annual_days',
    'rtt_employer_annual_days','leave_acquisition_start_day','leave_acquisition_end_month','leave_acquisition_end_day','leave_prorate_on_entry','leave_prorate_on_exit',
    'leave_carryover_max_days','cost_currency','weekly_pattern','weekly_work_pattern'];
  END IF;
  assignments:='';
  FOR k IN SELECT jsonb_object_keys(payload) LOOP
   IF NOT k=ANY(allowed) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='RH_PATCH_FIELD_NOT_EDITABLE'; END IF;
   assignments:=assignments||CASE WHEN assignments='' THEN '' ELSE ',' END||format('%I=(jsonb_populate_record(null::public.%I,$1)).%I',k,object_name,k);
  END LOOP;
  IF assignments='' THEN CONTINUE; END IF;
  IF record_id IS NULL THEN RAISE EXCEPTION 'RH_CONTRACT_REQUIRED_FOR_PATCH'; END IF;
  EXECUTE format('UPDATE public.%I SET %s,updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=$2',object_name,assignments) USING payload,record_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION 'RH_PATCH_RECORD_NOT_FOUND'; END IF;
 END LOOP;
END $function$;
REVOKE ALL ON FUNCTION public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb) TO anon,authenticated,service_role;

CREATE TEMP TABLE fixture_hr_legacy AS SELECT oid,prosrc,proacl::text acl,proowner FROM pg_proc WHERE oid=to_regprocedure('public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)');
\ir admin-demo-hr-create-resource.sql

DO $$
BEGIN
 IF NOT has_function_privilege('authenticated','public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)','EXECUTE')
 OR has_function_privilege('anon','public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)','EXECUTE')
 OR has_function_privilege('service_role','public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)','EXECUTE')
 OR has_table_privilege('authenticated','public.hr_resource_commands','SELECT,INSERT,UPDATE,DELETE')
 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.hr_resource_commands'::regclass)
 THEN RAISE EXCEPTION 'Extended contract ACL mismatch'; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000001';
SET fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.aal='aal2';
SET fixture.writer='yes';

CREATE FUNCTION pg_temp.try_create(p_payload jsonb,p_site uuid DEFAULT NULL,p_tenant uuid DEFAULT '10000000-0000-4000-8000-000000000001')
 RETURNS TABLE(employee_id uuid,employee_number text,contract_id uuid)
 LANGUAGE sql SECURITY INVOKER AS $$
 SELECT * FROM public.create_hr_employee_with_contract(target_organization_id=>p_tenant,
  employee_first_name=>'Synthetic',employee_last_name=>'Extended',employee_site_id=>p_site,
  contract_start_date=>'2026-12-01',contract_weekly_hours=>24,resource_payload=>p_payload)
$$;
DO $$
DECLARE one record; two record; historical record;
 payload constant jsonb:='{"request_id":"40000000-0000-4000-8000-000000000001","employee":{"site_free_text":"Synthetic cohort"},"contract":{"cost_currency":"EUR","weekly_hours":24,"leave_acquisition_start_month":6}}';
BEGIN
 SELECT * INTO STRICT historical FROM public.create_hr_employee_with_contract(
  '10000000-0000-4000-8000-000000000001'::uuid,'Synthetic','Historical positional',NULL);
 IF historical.employee_id IS NULL OR historical.contract_id IS NOT NULL THEN RAISE EXCEPTION 'Historic positional request drifted'; END IF;
 SELECT * INTO STRICT historical FROM public.create_hr_employee_with_contract(
  target_organization_id=>'10000000-0000-4000-8000-000000000001',employee_first_name=>'Synthetic',employee_last_name=>'Historical named');
 IF historical.employee_id IS NULL THEN RAISE EXCEPTION 'Historic named request drifted'; END IF;

 SELECT * INTO STRICT one FROM pg_temp.try_create(payload,'30000000-0000-4000-8000-000000000001');
 SELECT * INTO STRICT two FROM pg_temp.try_create(payload,'30000000-0000-4000-8000-000000000001');
 IF one.employee_id IS NULL OR one.contract_id IS NULL OR one IS DISTINCT FROM two THEN RAISE EXCEPTION 'Idempotence failed'; END IF;
 BEGIN PERFORM pg_temp.try_create(payload); RAISE EXCEPTION 'Different request replayed';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'RH_IDEMPOTENCY_CONFLICT' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000002',false);
 BEGIN PERFORM pg_temp.try_create(payload,'30000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Different actor replayed';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'RH_IDEMPOTENCY_CONFLICT' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.uid','20000000-0000-4000-8000-000000000001',false),set_config('fixture.aal','aal1',false);
 BEGIN PERFORM pg_temp.try_create(payload); RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'RH_WRITE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal2',false),set_config('fixture.writer','no',false);
 BEGIN PERFORM pg_temp.try_create(payload); RAISE EXCEPTION 'Canonical writer required';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'RH_WRITE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.writer','yes',false);
 BEGIN PERFORM pg_temp.try_create(payload,NULL,'10000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'Foreign tenant accepted';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'RH_WRITE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM pg_temp.try_create(jsonb_set(payload,'{request_id}','"40000000-0000-4000-8000-000000000002"'),'30000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'Foreign site accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Le site sélectionné est invalide.' THEN RAISE; END IF; END;
 BEGIN PERFORM pg_temp.try_create(payload||'{"employee":{"site_id":"30000000-0000-4000-8000-000000000002"}}');
  RAISE EXCEPTION 'Relation override accepted';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'RH_INVALID_RESOURCE_PATCH' THEN RAISE; END IF; END;
 BEGIN PERFORM pg_temp.try_create('{"request_id":"40000000-0000-4000-8000-000000000003","contract":{"cost_currency":"bad"}}');
  RAISE EXCEPTION 'Invalid patch accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END
$$;
RESET ROLE;

\ir admin-demo-hr-create-resource-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM fixture_hr_legacy b JOIN pg_proc f USING (oid) WHERE f.prosrc IS DISTINCT FROM b.prosrc
  OR f.proowner IS DISTINCT FROM b.proowner OR f.proacl::text IS DISTINCT FROM b.acl)
 OR to_regprocedure('public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)') IS NOT NULL
 OR (SELECT count(*) FROM public.hr_resource_commands)<>1
 OR (SELECT count(*) FROM public.hr_employees)<>3
 OR (SELECT count(*) FROM public.hr_employee_contracts)<>1
 OR (SELECT count(*) FROM public.fixture_hr_audit)<>6
 OR NOT EXISTS(SELECT FROM public.hr_resource_commands r JOIN public.hr_employees e ON e.id=r.employee_id
   JOIN public.hr_employee_contracts c ON c.id=r.contract_id AND c.employee_id=e.id
   WHERE e.site_free_text='Synthetic cohort' AND c.cost_currency='EUR' AND c.weekly_hours=24 AND c.leave_acquisition_start_month=6)
 THEN RAISE EXCEPTION 'Rollback or retained employee, contract, audit and idempotence drifted'; END IF;
END
$$;

-- Reinstallation must reuse the existing receipt and produce no duplicate.
\ir admin-demo-hr-create-resource.sql
SET ROLE authenticated;
SELECT employee_id FROM pg_temp.try_create(
 '{"request_id":"40000000-0000-4000-8000-000000000001","employee":{"site_free_text":"Synthetic cohort"},"contract":{"cost_currency":"EUR","weekly_hours":24,"leave_acquisition_start_month":6}}',
 '30000000-0000-4000-8000-000000000001') \gset
RESET ROLE;
SELECT 1/(CASE WHEN count(*)=1 AND min(employee_id::text)=:'employee_id' THEN 1 ELSE 0 END) FROM public.hr_resource_commands;
\echo ADMIN_DEMO_HR_CREATE_RESOURCE_PASS


-- Creation-reference projection tests. The exact extended writer remains installed.
CREATE SCHEMA p6one_session_read;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT auth.uid() WHERE current_setting('fixture.active_session',true)='yes'
$$;
CREATE OR REPLACE FUNCTION public.has_organization_role(uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='10000000-0000-4000-8000-000000000001' AND 'admin'=ANY($2) AND auth.uid() IS NOT NULL
  AND coalesce(current_setting('fixture.creation_role',true),'yes')='yes'
$$;
ALTER TABLE public.hr_sites ADD COLUMN code text,ADD COLUMN name text;
ALTER TABLE public.hr_work_schedules ADD COLUMN code text,ADD COLUMN name text,
 ADD COLUMN weekly_hours numeric,ADD COLUMN annual_working_days integer;
UPDATE public.hr_sites SET code='AST-A',name='AST fixture A' WHERE id='30000000-0000-4000-8000-000000000001';
INSERT INTO public.hr_sites(id,organization_id,is_active,code,name)
 VALUES ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',false,'OFF','Inactive');
INSERT INTO public.hr_work_schedules(id,organization_id,is_active,code,name,schedule_type,weekly_hours,annual_working_days,
 monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours)
 VALUES
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true,'35H','Fixture 35 h','weekly_hours',35,220,7,7,7,7,7,0,0),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',true,'OTHER','Other organization','weekly_hours',35,220,7,7,7,7,7,0,0),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',false,'OFF','Inactive','weekly_hours',35,220,7,7,7,7,7,0,0);
ALTER TABLE public.hr_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_work_schedules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.hr_sites,public.hr_work_schedules TO authenticated;
\ir sirh-resource-creation-references.sql
DO $exec$
BEGIN
 IF has_function_privilege('anon','public.p6one_hr_resource_creation_references(uuid)','EXECUTE')
    OR has_function_privilege('service_role','public.p6one_hr_resource_creation_references(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'RH_CREATE_REFERENCES_UNEXPECTED_GRANT'; END IF;
END
$exec$;
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000001';
SET fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.aal='aal2';
SET fixture.writer='yes';
SET fixture.creation_role='yes';
SET fixture.active_session='yes';
DO $reads$
DECLARE receipt jsonb;
BEGIN
 IF (SELECT count(*) FROM public.hr_sites)<>0 OR (SELECT count(*) FROM public.hr_work_schedules)<>0
 THEN RAISE EXCEPTION 'RH_CREATE_REFERENCES_DIRECT_RLS_FIXTURE_INVALID'; END IF;
 receipt:=public.p6one_hr_resource_creation_references('10000000-0000-4000-8000-000000000001');
 IF receipt-'organizationId'-'sites'-'workSchedules'<>'{}'::jsonb
  OR receipt->>'organizationId'<>'10000000-0000-4000-8000-000000000001'
  OR jsonb_array_length(receipt->'sites')<>1 OR jsonb_array_length(receipt->'workSchedules')<>1
  OR receipt->'sites'->0<>'{"id":"30000000-0000-4000-8000-000000000001","code":"AST-A","name":"AST fixture A"}'::jsonb
  OR receipt->'workSchedules'->0->>'id'<>'40000000-0000-4000-8000-000000000001'
  OR receipt->'workSchedules'->0->>'weekly_hours'<>'35'
  OR receipt->'workSchedules'->0->>'monday_hours'<>'7'
 THEN RAISE EXCEPTION 'RH_CREATE_REFERENCES_PAYLOAD_INVALID'; END IF;
 BEGIN
  PERFORM public.p6one_hr_resource_creation_references('10000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'RH_CREATE_REFERENCES_CROSS_TENANT_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 FOR scenario IN 1..5 LOOP
  PERFORM set_config('fixture.writer',CASE WHEN scenario=1 THEN 'no' ELSE 'yes' END,true);
  PERFORM set_config('fixture.creation_role',CASE WHEN scenario=2 THEN 'no' ELSE 'yes' END,true);
  PERFORM set_config('fixture.active_session',CASE WHEN scenario=3 THEN 'no' ELSE 'yes' END,true);
  PERFORM set_config('fixture.aal',CASE WHEN scenario=4 THEN 'aal1' ELSE 'aal2' END,true);
  PERFORM set_config('fixture.iss',CASE WHEN scenario=5 THEN 'https://other.invalid/auth/v1' ELSE 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1' END,true);
  BEGIN
   PERFORM public.p6one_hr_resource_creation_references('10000000-0000-4000-8000-000000000001');
   RAISE EXCEPTION 'RH_CREATE_REFERENCES_UNAUTHORIZED_READ';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END
$reads$;
RESET ROLE;
\ir sirh-resource-creation-references-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_hr_resource_creation_references(uuid)') IS NOT NULL
    OR (SELECT count(*) FROM public.hr_sites)<>3 OR (SELECT count(*) FROM public.hr_work_schedules)<>3
    OR (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace
     AND proname='create_hr_employee_with_contract')<>2
 THEN RAISE EXCEPTION 'RH_CREATE_REFERENCES_ROLLBACK_INVALID'; END IF;
END
$rollback$;
SELECT 'RH_RESOURCE_CREATION_REFERENCES_PG_PASS';
