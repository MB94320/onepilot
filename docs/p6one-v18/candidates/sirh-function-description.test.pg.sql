\set ON_ERROR_STOP on
DO $sandbox$ BEGIN IF current_database()<>'p6one_rh_function_reference_fixture' THEN RAISE EXCEPTION 'WRONG_FIXTURE_DATABASE'; END IF; END $sandbox$;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
GRANT USAGE ON SCHEMA public,auth,p6one_session_read TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('fixture.uid',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('iss',current_setting('fixture.iss',true),'aal',current_setting('fixture.aal',true))$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT CASE WHEN current_setting('fixture.active',true)='yes' THEN auth.uid() END$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT auth.uid() IS NOT NULL AND $1='d3600000-0000-4000-8002-000000000000' AND $2='resources'
  AND ($3 IN ('READ','WRITE') OR $3='ADMIN' AND current_setting('fixture.admin',true)='yes')$$;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.organizations(id uuid PRIMARY KEY);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,status text,starts_at timestamptz,ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.hr_jobs(id uuid PRIMARY KEY,organization_id uuid);
CREATE TABLE public.hr_departments(id uuid PRIMARY KEY,organization_id uuid,parent_department_id uuid);
CREATE TABLE public.hr_functions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations ON DELETE CASCADE,
 job_id uuid REFERENCES public.hr_jobs ON DELETE SET NULL,code text NOT NULL,name text NOT NULL,description text,
 management_level integer NOT NULL DEFAULT 0,is_managerial boolean NOT NULL DEFAULT false,display_order integer NOT NULL DEFAULT 0,
 is_active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid REFERENCES auth.users ON DELETE SET NULL,updated_by uuid REFERENCES auth.users ON DELETE SET NULL
);
CREATE TABLE public.hr_employees(id uuid PRIMARY KEY,organization_id uuid,function_id uuid REFERENCES public.hr_functions);
CREATE TABLE public.hr_audit_logs(
 organization_id uuid,employee_id uuid,entity_type text,entity_id uuid,action text,old_values jsonb,new_values jsonb,
 performed_by uuid,performed_at timestamptz,metadata jsonb,CONSTRAINT hr_audit_logs_entity_type_check
 CHECK(entity_type IN('employee','contract','time_activity','skill_assessment','hr_reference','recruitment','onboarding','review','review_cycle'))
);
ALTER TABLE public.hr_functions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.hr_functions TO authenticated;
CREATE POLICY rh_catalogue_read ON public.hr_functions FOR SELECT TO authenticated
 USING(organization_id='d3600000-0000-4000-8002-000000000000'::uuid AND public.p6one_authorize(organization_id,'resources','READ'));
CREATE POLICY rh_catalogue_insert ON public.hr_functions FOR INSERT TO authenticated
 WITH CHECK(organization_id='d3600000-0000-4000-8002-000000000000'::uuid AND public.p6one_authorize(organization_id,'resources','WRITE'));
CREATE OR REPLACE FUNCTION public.p6one_hr_reference_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE body jsonb:=to_jsonb(NEW); linked_id uuid; linked_table text; linked_column text; valid boolean;
BEGIN
 IF NOT TG_TABLE_NAME=ANY(ARRAY['hr_sites','hr_departments','hr_job_families','hr_jobs','hr_functions','hr_contract_types','hr_work_schedules','hr_absence_types','hr_holiday_calendars','hr_holidays','hr_employer_charge_profiles']) THEN RAISE EXCEPTION 'RH_REFERENCE_TABLE_INVALID'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id) THEN RAISE EXCEPTION 'RH_REFERENCE_IDENTITY_IMMUTABLE'; END IF;
 -- Serialize hierarchy changes so concurrent parent edits cannot create cycles.
 PERFORM pg_advisory_xact_lock(hashtextextended('rh-references:'||NEW.organization_id::text,0));
 FOR linked_column,linked_table IN
  SELECT column_name,target_table FROM (VALUES
   ('hr_departments','site_id','hr_sites'),('hr_departments','parent_department_id','hr_departments'),
   ('hr_jobs','job_family_id','hr_job_families'),('hr_functions','job_id','hr_jobs'),
   ('hr_holiday_calendars','site_id','hr_sites'),('hr_holidays','calendar_id','hr_holiday_calendars')
  ) AS links(source_table,column_name,target_table) WHERE source_table=TG_TABLE_NAME
 LOOP
  linked_id:=nullif(body->>linked_column,'')::uuid;
  IF linked_id IS NOT NULL THEN
   -- Identifiers come only from the constant allowlist above; data is bound.
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I WHERE id=$1 AND organization_id=$2)',linked_table) INTO valid USING linked_id,NEW.organization_id;
   IF NOT valid THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REFERENCE_TENANT_DENIED'; END IF;
  END IF;
 END LOOP;
 IF TG_TABLE_NAME='hr_departments' AND nullif(body->>'parent_department_id','') IS NOT NULL THEN
  WITH RECURSIVE parents AS (
   SELECT d.id,d.parent_department_id,ARRAY[d.id] AS path FROM public.hr_departments d WHERE d.id=(body->>'parent_department_id')::uuid AND d.organization_id=NEW.organization_id
   UNION ALL SELECT d.id,d.parent_department_id,p.path||d.id FROM public.hr_departments d JOIN parents p ON d.id=p.parent_department_id WHERE d.organization_id=NEW.organization_id AND NOT d.id=ANY(p.path)
  ) SELECT EXISTS(SELECT 1 FROM parents WHERE id=NEW.id) INTO valid;
  IF valid OR (body->>'parent_department_id')::uuid=NEW.id THEN RAISE EXCEPTION 'RH_REFERENCE_HIERARCHY_CYCLE'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.created_by:=auth.uid(); ELSE NEW.created_by:=OLD.created_by;NEW.created_at:=OLD.created_at; END IF;
 NEW.updated_by:=auth.uid();NEW.updated_at:=clock_timestamp();
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.p6one_hr_reference_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; event text;
BEGIN
 IF NOT TG_TABLE_NAME=ANY(ARRAY['hr_sites','hr_departments','hr_job_families','hr_jobs','hr_functions','hr_contract_types','hr_work_schedules','hr_absence_types','hr_holiday_calendars','hr_holidays','hr_employer_charge_profiles']) OR TG_WHEN<>'AFTER' THEN RAISE EXCEPTION 'RH_REFERENCE_AUDIT_CONTEXT_INVALID'; END IF;
 item:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 event:=CASE WHEN TG_OP='INSERT' THEN 'created' WHEN TG_OP='DELETE' THEN 'deleted' WHEN item->>'is_active'='false' AND to_jsonb(OLD)->>'is_active'='true' THEN 'archived' WHEN item->>'is_active'='true' AND to_jsonb(OLD)->>'is_active'='false' THEN 'reactivated' ELSE 'updated' END;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES((item->>'organization_id')::uuid,NULL,'hr_reference',(item->>'id')::uuid,event,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_hr_reference','table',TG_TABLE_NAME));
 RETURN NULL;
END $$;
CREATE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;
CREATE TRIGGER hr_functions_set_updated_at BEFORE UPDATE ON public.hr_functions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER rh_reference_integrity_update BEFORE UPDATE ON public.hr_functions FOR EACH ROW
 WHEN (((old.organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid) OR (new.organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid)))
 EXECUTE FUNCTION public.p6one_hr_reference_integrity();
CREATE TRIGGER rh_reference_audit_update AFTER UPDATE ON public.hr_functions FOR EACH ROW
 WHEN (((old.organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid) OR (new.organization_id = 'd3600000-0000-4000-8002-000000000000'::uuid)))
 EXECUTE FUNCTION public.p6one_hr_reference_audit();
INSERT INTO auth.users VALUES ('73700000-0000-4000-8000-000000000001');
INSERT INTO public.organizations VALUES ('d3600000-0000-4000-8002-000000000000'),('73700000-0000-4000-8000-000000000002');
INSERT INTO public.organization_members VALUES ('d3600000-0000-4000-8002-000000000000','73700000-0000-4000-8000-000000000001','active',now(),NULL,NULL,NULL);
INSERT INTO public.hr_jobs VALUES ('73700000-0000-4000-8000-000000000003','d3600000-0000-4000-8002-000000000000'),
 ('73700000-0000-4000-8000-000000000004','73700000-0000-4000-8000-000000000002');
INSERT INTO public.hr_functions(id,organization_id,job_id,code,name,description,management_level,is_managerial,updated_at)
 VALUES ('73700000-0000-4000-8000-000000000005','d3600000-0000-4000-8002-000000000000','73700000-0000-4000-8000-000000000003','RH-QA','Fonction QA','Description QA',2,true,'2020-01-01'),
 ('73700000-0000-4000-8000-000000000006','73700000-0000-4000-8000-000000000002','73700000-0000-4000-8000-000000000004','RH-QA','Fonction externe',NULL,0,false,'2020-01-01');
INSERT INTO public.hr_employees VALUES ('73700000-0000-4000-8000-000000000007','d3600000-0000-4000-8002-000000000000','73700000-0000-4000-8000-000000000005');
\ir sirh-function-description.sql
SET ROLE authenticated;
SET fixture.uid='73700000-0000-4000-8000-000000000001';
SET fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.aal='aal2';
SET fixture.active='yes';
SET fixture.admin='yes';
DO $checks$
DECLARE
 nexa constant uuid:='d3600000-0000-4000-8002-000000000000';
 outside constant uuid:='73700000-0000-4000-8000-000000000002';
 target constant uuid:='73700000-0000-4000-8000-000000000005';
 foreign_target constant uuid:='73700000-0000-4000-8000-000000000006';
 stamp constant timestamptz:='2020-01-01';
 receipt jsonb;
 check_name text;
BEGIN
 UPDATE public.hr_functions SET description='Forbidden direct update' WHERE id=target;
 IF FOUND THEN RAISE EXCEPTION 'DIRECT_UPDATE_OPENED'; END IF;
 IF public.p6one_hr_function_description_capability(nexa)<>'{"scope":"description","can_write":true}'::jsonb
  OR public.p6one_hr_function_description_capability(outside) IS NOT NULL THEN RAISE EXCEPTION 'SCOPE_MISMATCH'; END IF;
 FOR check_name IN SELECT unnest(ARRAY['admin','active','aal','iss']) LOOP
  PERFORM set_config('fixture.'||check_name,'no',true);
  IF (public.p6one_hr_function_description_capability(nexa)->>'can_write')::boolean IS NOT FALSE THEN
   RAISE EXCEPTION 'CAPABILITY_CHECK_MISSED %',check_name;
  END IF;
  BEGIN PERFORM public.p6one_hr_save_function_description(nexa,target,stamp,'{"name":"Denied"}');
   RAISE EXCEPTION 'EXPECTED_DENIAL %',check_name; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('fixture.'||check_name,CASE check_name WHEN 'aal' THEN 'aal2'
     WHEN 'iss' THEN 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1' ELSE 'yes' END,true);
 END LOOP;
 BEGIN PERFORM public.p6one_hr_save_function_description(outside,foreign_target,stamp,'{"name":"Forbidden"}');
  RAISE EXCEPTION 'EXPECTED_OTHER_TENANT'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.p6one_hr_save_function_description(nexa,foreign_target,stamp,'{"name":"Forbidden"}');
  RAISE EXCEPTION 'EXPECTED_OTHER_FUNCTION'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.p6one_hr_save_function_description(nexa,target,stamp,'{"name":"Forbidden","job_id":null}');
  RAISE EXCEPTION 'EXPECTED_MIXED_DENIAL'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 receipt:=public.p6one_hr_save_function_description(nexa,target,stamp,'{"name":"Fonction QA corrigée","description":null}');
 IF receipt->>'name'<>'Fonction QA corrigée' OR receipt->'description'<>'null'::jsonb OR receipt->>'changed'<>'true'
 OR (receipt->>'updated_at')::timestamptz<=stamp THEN RAISE EXCEPTION 'INVALID_RECEIPT'; END IF;
 IF NOT EXISTS(SELECT FROM public.hr_functions WHERE id=target AND organization_id=nexa AND name='Fonction QA corrigée'
     AND description IS NULL AND updated_at=(receipt->>'updated_at')::timestamptz
     AND code='RH-QA' AND job_id='73700000-0000-4000-8000-000000000003' AND management_level=2 AND is_managerial AND is_active)
 THEN RAISE EXCEPTION 'CATALOGUE_READBACK'; END IF;
 BEGIN PERFORM public.p6one_hr_save_function_description(nexa,target,stamp,'{"name":"Stale"}');
  RAISE EXCEPTION 'EXPECTED_VERSION_DENIAL'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF (public.p6one_hr_save_function_description(nexa,target,(receipt->>'updated_at')::timestamptz,'{"name":"Fonction QA corrigée"}')->>'changed')::boolean
 THEN RAISE EXCEPTION 'NOOP_WRITES'; END IF;
END
$checks$;
RESET ROLE;
DO $audit$
BEGIN
 IF (SELECT count(*) FROM public.hr_audit_logs)<>1 OR NOT EXISTS(
  SELECT FROM public.hr_audit_logs WHERE entity_type='hr_reference' AND entity_id='73700000-0000-4000-8000-000000000005'
   AND organization_id='d3600000-0000-4000-8002-000000000000' AND performed_by='73700000-0000-4000-8000-000000000001'
   AND action='updated' AND metadata@>'{"source":"canonical_hr_reference","table":"hr_functions"}'
   AND old_values->>'name'='Fonction QA' AND new_values->>'name'='Fonction QA corrigée'
 ) OR NOT EXISTS(SELECT FROM public.hr_employees WHERE function_id='73700000-0000-4000-8000-000000000005')
 THEN RAISE EXCEPTION 'AUDIT_OR_DEPENDENCY_CHANGED'; END IF;
 IF has_function_privilege('anon','public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb)','EXECUTE') OR
    has_function_privilege('service_role','public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'ACL_UNEXPECTED'; END IF;
END
$audit$;
SELECT 'RH_FUNCTION_DESCRIPTION_PG17_PASS';
\ir sirh-function-description-rollback.sql
DO $rollback_check$
BEGIN
 IF to_regprocedure('public.p6one_hr_save_function_description(uuid,uuid,timestamptz,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_function_description_capability(uuid)') IS NOT NULL
 OR NOT EXISTS(SELECT FROM public.hr_functions WHERE name='Fonction QA corrigée')
 OR (SELECT count(*) FROM public.hr_audit_logs)<>1
 THEN RAISE EXCEPTION 'ROLLBACK_LOSS'; END IF;
END
$rollback_check$;
SELECT 'RH_FUNCTION_DESCRIPTION_ROLLBACK_PG17_PASS';
