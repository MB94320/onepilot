BEGIN;
-- Close the new surface and keep recruitment records and their audit history.
REVOKE SELECT ON public.hr_recruitment_requisitions,public.hr_recruitment_applications FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_hr_recruitment_command(uuid,text,uuid,integer,text,jsonb),
  public.p6one_hr_recruitment_history(uuid,uuid),public.p6one_hr_recruitment_can_read(uuid) FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
