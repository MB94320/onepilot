-- Close membership-only recalculation paths before admitting partial invitations.
-- Existing ACLs, membership rules and trusted internal trigger calls are preserved.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $patch$
DECLARE
 v_veto regprocedure:=to_regprocedure('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)');
 v_target regprocedure;
 v_definition text;
 v_patch text[];
BEGIN
 IF (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=v_veto)
    IS DISTINCT FROM '0fc4d06f1eb0bfa675e5a4250dd88886'
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE
      oid=to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)'))
    IS DISTINCT FROM 'b8876148a4826030bb5e6deac0b08bed'
 OR NOT EXISTS (
   SELECT FROM pg_proc veto JOIN pg_roles owner_role ON owner_role.oid=veto.proowner
    AND (owner_role.rolsuper OR owner_role.rolbypassrls)
   JOIN pg_class ceiling ON ceiling.oid=to_regclass('p6one_admin_invite_claim.membership_module_ceilings')
    AND ceiling.relowner=veto.proowner AND ceiling.relrowsecurity AND ceiling.relforcerowsecurity
   WHERE veto.oid=v_veto AND NOT EXISTS(SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) actor(role_name)
    WHERE has_function_privilege(actor.role_name,v_veto,'EXECUTE'))
 )
 THEN RAISE EXCEPTION 'ADM_INVITE_LEGACY_VETO_DEPENDENCY'; END IF;

 FOREACH v_patch SLICE 1 IN ARRAY ARRAY[
  ARRAY['public.recalculate_expense_report_totals(uuid)','a564b985541f425b4a3937b6ba6e636d',$old$  if auth.uid() is not null and not public.is_organization_member(target_organization_id) then$old$,$new$  if auth.uid() is not null and (
    p6one_admin_invite_claim.module_excluded(target_organization_id,auth.uid(),'finance')
    or not public.is_organization_member(target_organization_id)
  ) then$new$],
  ARRAY['public.recalculate_project_physical_progress(uuid)','0d7fa1c61ccdef0145931246bd7a925c',$old$  calculated_progress numeric(7,4);
begin
  if auth.uid() is not null and not public.is_organization_member(
    (select organization_id from public.project_projects where id = target_project_id)
  ) then$old$,$new$  calculated_progress numeric(7,4);
  target_organization_id uuid;
begin
  select organization_id into target_organization_id
  from public.project_projects where id = target_project_id;
  if auth.uid() is not null and (
    p6one_admin_invite_claim.module_excluded(target_organization_id,auth.uid(),'projects')
    or not public.is_organization_member(target_organization_id)
  ) then$new$]
 ] LOOP
  v_target:=to_regprocedure(v_patch[1]);
  IF NOT EXISTS (
    SELECT FROM pg_proc target JOIN pg_proc veto ON veto.oid=v_veto AND target.proowner=veto.proowner
    WHERE target.oid=v_target AND target.prosecdef
      AND md5(replace(target.prosrc,chr(13)||chr(10),chr(10)))=v_patch[2]
      AND has_function_privilege('authenticated',v_target,'EXECUTE')
      AND NOT has_function_privilege('anon',v_target,'EXECUTE')
  ) THEN RAISE EXCEPTION 'ADM_INVITE_LEGACY_VETO_BASELINE'; END IF;
  v_definition:=replace(pg_get_functiondef(v_target),chr(13)||chr(10),chr(10));
  IF cardinality(string_to_array(v_definition,v_patch[3])) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ADM_INVITE_LEGACY_VETO_ANCHOR'; END IF;
  EXECUTE replace(v_definition,v_patch[3],v_patch[4]);
 END LOOP;
END
$patch$;
COMMIT;
