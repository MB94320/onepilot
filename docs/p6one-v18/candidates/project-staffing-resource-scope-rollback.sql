-- Restore the guarded legacy project detail fallback and preserve every assignment.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_project_resource_scope(uuid,uuid,boolean);
DROP FUNCTION public.p6_project_staffing_assignment_write(uuid,uuid,uuid,timestamptz,uuid,uuid,uuid,date,date,numeric,numeric,text,boolean);
DO $staffing_integrity$
DECLARE v_definition text;
 v_old constant text:=$previous$  IF NOT p6one_staffing_private.can_manage_project_assignment(NEW.organization_id,NEW.project_id) AND (NEW.organization_id<>'d3600000-0000-4000-8002-000000000000'::uuid OR NEW.project_id<>'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid OR NOT EXISTS(SELECT FROM p6one_admin.demo360_hr_unlinked_commands k WHERE k.organization_id=NEW.organization_id AND k.employee_id=NEW.employee_id AND k.request_id='e20a30fd-6d29-4ee1-9365-3fe9d02f6aac'::uuid)) THEN$previous$;
 v_new constant text:=$next$  IF NEW.organization_id<>'d3600000-0000-4000-8002-000000000000'::uuid OR NEW.project_id<>'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid OR NOT EXISTS(SELECT FROM p6one_admin.demo360_hr_unlinked_commands k WHERE k.organization_id=NEW.organization_id AND k.employee_id=NEW.employee_id AND k.request_id='e20a30fd-6d29-4ee1-9365-3fe9d02f6aac'::uuid) THEN$next$;
BEGIN
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc WHERE oid=to_regprocedure('p6one_staffing_private.assert_assignment_resource()')
  AND md5(prosrc)='069640c6d24a63a2292f0708e133b818';
 IF v_definition IS NULL OR (length(v_definition)-length(replace(v_definition,v_old,'')))/length(v_old)<>1
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_RESOURCE_TRIGGER_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_staffing_private.assert_assignment_resource()') AND md5(prosrc)='83e73d8aa54d9ac9dbcbb8eb68037ba7')
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_RESOURCE_TRIGGER_RESULT_DRIFT'; END IF;
END
$staffing_integrity$;
DROP FUNCTION p6one_staffing_private.can_manage_project_assignment(uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
