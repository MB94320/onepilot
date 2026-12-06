BEGIN;
DROP FUNCTION public.p6one_hr_save_onboarding(uuid,uuid,timestamptz,jsonb);
DROP POLICY rh_onboarding_governed_read ON public.hr_onboarding_plans;
DROP FUNCTION public.p6one_hr_onboarding_record_access(uuid,uuid,text);
DROP TRIGGER rh_onboarding_tutoring_boundary ON public.hr_onboarding_plans;
DROP TRIGGER rh_onboarding_step_dates_boundary ON public.hr_onboarding_plans;
DROP TRIGGER rh_onboarding_boundary ON public.hr_onboarding_plans;
DROP FUNCTION public.p6one_hr_onboarding_tutoring_boundary();
DROP FUNCTION public.p6one_hr_onboarding_step_dates_boundary();
DROP FUNCTION public.p6one_hr_onboarding_boundary();
-- The expanded audit vocabulary remains valid for retained onboarding events.
NOTIFY pgrst,'reload schema';
COMMIT;
