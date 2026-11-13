BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
ALTER TABLE public.hr_audit_logs DROP CONSTRAINT hr_audit_logs_entity_type_check;
ALTER TABLE public.hr_audit_logs ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK(entity_type IN('employee','contract','time_activity','skill_assessment'));
CREATE OR REPLACE FUNCTION public.p6one_hr_time_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item public.hr_time_activity_entries;
BEGIN
 item:=CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES(item.organization_id,item.employee_id,'time_activity',item.id,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'updated' ELSE 'deleted' END,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_time'));
 RETURN NULL;
END $$;
ALTER FUNCTION public.p6one_hr_time_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_time_audit() FROM PUBLIC,anon,authenticated;
COMMIT;
