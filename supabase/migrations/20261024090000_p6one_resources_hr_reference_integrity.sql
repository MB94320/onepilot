BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Existing reference tables, existing restrictive Resources policies and audit
-- ledger only. No identity, role, grant, parallel master or business RLS change.
-- The canonical named-preset seed supplies all eight columns explicitly.
-- Existing rows/presets stay intact; new ad-hoc rhythms must state their days.
ALTER TABLE public.hr_work_schedules
 ALTER COLUMN working_days_per_week DROP DEFAULT,
 ALTER COLUMN monday_hours DROP DEFAULT,ALTER COLUMN tuesday_hours DROP DEFAULT,
 ALTER COLUMN wednesday_hours DROP DEFAULT,ALTER COLUMN thursday_hours DROP DEFAULT,
 ALTER COLUMN friday_hours DROP DEFAULT,ALTER COLUMN saturday_hours DROP DEFAULT,
 ALTER COLUMN sunday_hours DROP DEFAULT;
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
REVOKE ALL ON FUNCTION public.p6one_hr_reference_integrity() FROM PUBLIC,anon,authenticated;

ALTER TABLE public.hr_audit_logs DROP CONSTRAINT hr_audit_logs_entity_type_check;
ALTER TABLE public.hr_audit_logs ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK(entity_type IN('employee','contract','time_activity','skill_assessment','onboarding','review','review_cycle','hr_reference'));
-- Definer is necessary only for insertion into the existing immutable ledger:
-- authenticated has no audit INSERT. No user-supplied SQL or other writes.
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
ALTER FUNCTION public.p6one_hr_reference_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_reference_audit() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE name text; BEGIN
 FOREACH name IN ARRAY ARRAY['hr_sites','hr_departments','hr_job_families','hr_jobs','hr_functions','hr_contract_types','hr_work_schedules','hr_absence_types','hr_holiday_calendars','hr_holidays','hr_employer_charge_profiles'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS rh_reference_integrity ON public.%I',name);
  EXECUTE format('DROP TRIGGER IF EXISTS rh_reference_audit ON public.%I',name);
  EXECUTE format('CREATE TRIGGER rh_reference_integrity BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_reference_integrity()',name);
  EXECUTE format('CREATE TRIGGER rh_reference_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_reference_audit()',name);
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
