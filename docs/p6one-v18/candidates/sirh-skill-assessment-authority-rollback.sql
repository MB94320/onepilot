BEGIN;
DROP POLICY hr_skill_authorized_audit_read ON public.hr_audit_logs;
DROP POLICY hr_skill_authorized_record_read ON public.hr_employee_skills;
DROP FUNCTION public.p6one_hr_save_skills(uuid,uuid,jsonb);
DROP FUNCTION public.p6one_hr_skill_record_access(uuid,uuid,text);
-- Preserve estimates, evidence, validation and audit created by the command.
NOTIFY pgrst,'reload schema';
COMMIT;
