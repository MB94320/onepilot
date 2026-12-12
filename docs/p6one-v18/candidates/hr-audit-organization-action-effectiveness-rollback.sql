-- Restore the register capability and disable only the scoped reviewer; preserve all ACT data.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';
DO $registry$
DECLARE definition text := pg_get_functiondef('public.p6one_hr_audit_actions_read(uuid,uuid)'::regprocedure);
 anchor constant text := '''effective'',a.effectiveness_status=''effective''';
 added constant text := ',''canReview'',CASE WHEN public.p6one_hr_audit_action_access(p_tenant,true) AND public.p6one_authorize(p_tenant,''quality'',''APPROVE'',''tenant'',NULL) THEN coalesce(p6one_hr_audit_action_owner_private.can_review(a),false) ELSE false END';
BEGIN
 IF cardinality(string_to_array(definition,anchor||added))<>2 THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_REGISTRY_CHANGED'; END IF;
 EXECUTE replace(definition,anchor||added,anchor);
END
$registry$;

DROP FUNCTION public.p6one_hr_audit_action_effectiveness(uuid,uuid,uuid,timestamptz,date,text,text);
DROP FUNCTION p6one_hr_audit_action_owner_private.effectiveness(uuid,uuid,uuid,timestamptz,date,text,text);
DROP FUNCTION p6one_hr_audit_action_owner_private.can_review(public.project_actions);
DROP TRIGGER p6_quality_z_capa_review_hr ON public.project_actions;
DROP FUNCTION p6one_delivery.quality_capa_review_guard();
NOTIFY pgrst,'reload schema';
COMMIT;
