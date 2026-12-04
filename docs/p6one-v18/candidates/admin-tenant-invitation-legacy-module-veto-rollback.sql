-- Keep the protection while any recorded partial membership depends on it.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
LOCK TABLE p6one_admin_invite_claim.membership_module_ceilings IN SHARE ROW EXCLUSIVE MODE;

DO $restore$
DECLARE v_target regprocedure; v_definition text; v_patch text[];
BEGIN
 IF EXISTS (SELECT FROM p6one_admin_invite_claim.membership_module_ceilings)
 THEN RAISE EXCEPTION 'ADM_INVITE_LEGACY_VETO_IN_USE'; END IF;
 FOREACH v_patch SLICE 1 IN ARRAY ARRAY[
  ARRAY['public.recalculate_expense_report_totals(uuid)','a564b985541f425b4a3937b6ba6e636d',$old$  if auth.uid() is not null and (
    p6one_admin_invite_claim.module_excluded(target_organization_id,auth.uid(),'finance')
    or not public.is_organization_member(target_organization_id)
  ) then$old$,$new$  if auth.uid() is not null and not public.is_organization_member(target_organization_id) then$new$],
  ARRAY['public.recalculate_project_physical_progress(uuid)','0d7fa1c61ccdef0145931246bd7a925c',$old$  calculated_progress numeric(7,4);
  target_organization_id uuid;
begin
  select organization_id into target_organization_id
  from public.project_projects where id = target_project_id;
  if auth.uid() is not null and (
    p6one_admin_invite_claim.module_excluded(target_organization_id,auth.uid(),'projects')
    or not public.is_organization_member(target_organization_id)
  ) then$old$,$new$  calculated_progress numeric(7,4);
begin
  if auth.uid() is not null and not public.is_organization_member(
    (select organization_id from public.project_projects where id = target_project_id)
  ) then$new$]
 ] LOOP
  v_target:=to_regprocedure(v_patch[1]);
  v_definition:=replace(pg_get_functiondef(v_target),chr(13)||chr(10),chr(10));
  IF cardinality(string_to_array(v_definition,v_patch[3])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_LEGACY_VETO_ROLLBACK_ANCHOR'; END IF;
  EXECUTE replace(v_definition,v_patch[3],v_patch[4]);
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=v_target) IS DISTINCT FROM v_patch[2]
  THEN RAISE EXCEPTION 'ADM_INVITE_LEGACY_VETO_ROLLBACK_DRIFT'; END IF;
 END LOOP;
END
$restore$;
COMMIT;
