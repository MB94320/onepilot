BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';
DO $patch$
DECLARE
 reverse boolean := true;
 item record;
 definition text;
 before_text text;
 after_text text;
BEGIN
 -- The existing effectiveness trigger remains the authority for independence, evidence, and closure.
 IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.project_actions'::regclass
  AND tgname='p6_quality_z_capa_review_hr' AND tgenabled IN ('O','A'))
 THEN RAISE EXCEPTION 'HR_AUDIT_EXACT_REVIEW_TRIGGER_PRECONDITION'; END IF;

 FOR item IN SELECT * FROM (VALUES
 ('public.p6one_hr_audit_read(uuid,uuid)', $old$PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);$old$,
  $new$IF p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,false) IS NOT TRUE THEN
   PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  END IF;$new$),
 ('public.p6one_hr_audit_responses_read(uuid,uuid)', $old$PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);$old$,
  $new$IF p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,false) IS NOT TRUE THEN
   PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  END IF;$new$),
 ('public.p6one_hr_audit_responses_read(uuid,uuid)', $old$'canWrite', p6one_delivery.hr_audit_response_editable(a)$old$,
  $new$'canWrite', p6one_delivery.hr_audit_legacy_allowed(p_tenant,true) AND p6one_delivery.hr_audit_response_editable(a)$new$),
 ('public.p6one_hr_audit_review_scope(uuid,uuid)', $old$PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);$old$,
  $new$IF p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,false) IS NOT TRUE THEN
   PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  END IF;$new$),
 ('public.p6one_hr_audit_review_scope(uuid,uuid)', $old$can_review := p6one_delivery.hr_audit_response_editable(audit)$old$,
  $new$can_review := (p6one_delivery.hr_audit_legacy_allowed(p_tenant,false)
    OR p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,true))
    AND p6one_delivery.hr_audit_response_editable(audit)$new$),
 ('public.p6one_hr_audit_review_response(uuid,uuid,uuid,integer)', $old$PERFORM p6one_delivery.require_hr_audit_access(p_tenant, true);$old$,
  $new$IF p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,true) IS NOT TRUE THEN
   PERFORM p6one_delivery.require_hr_audit_access(p_tenant, true);
  END IF;$new$),
 ('public.p6one_hr_audit_actions_read(uuid,uuid)', $old$IF public.p6one_hr_audit_action_access(p_tenant,false) IS NOT TRUE THEN$old$,
  $new$IF public.p6one_hr_audit_action_access(p_tenant,false) IS NOT TRUE
 AND NOT (p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,false)
  AND public.p6_feature_authorized(p_tenant,'quality.capa','READ') IS TRUE) THEN$new$),
 ('public.p6one_hr_audit_actions_read(uuid,uuid)', $old$'canReview',CASE WHEN public.p6one_hr_audit_action_access(p_tenant,true) AND public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL) THEN$old$,
  $new$'canReview',CASE WHEN (public.p6one_hr_audit_action_access(p_tenant,true) AND public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL))
   OR p6one_delivery.hr_audit_exact_capa_approval(p_tenant,p_audit) THEN$new$),
 ('p6one_hr_audit_action_owner_private.effectiveness(uuid,uuid,uuid,timestamptz,date,text,text)',
  $old$IF public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL) IS NOT TRUE
 THEN$old$,
  $new$IF (public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL) IS NOT TRUE)
 AND p6one_delivery.hr_audit_exact_capa_approval(p_tenant,p_audit) IS NOT TRUE
 THEN$new$),
 ('p6one_hr_audit_action_owner_private.effectiveness(uuid,uuid,uuid,timestamptz,date,text,text)',
  $old$IF NOT FOUND OR public.p6one_hr_audit_action_source_allowed(p_tenant,p_audit,action_row.source_entity_id,false) IS NOT TRUE$old$,
  $new$IF NOT FOUND OR (public.p6one_hr_audit_action_source_allowed(p_tenant,p_audit,action_row.source_entity_id,false) IS NOT TRUE
 AND p6one_delivery.hr_audit_exact_capa_source(p_tenant,p_audit,action_row.source_entity_id) IS NOT TRUE)$new$),
 ('p6one_delivery.action_project_source_guard()',
  $old$OR public.p6one_hr_audit_action_source_allowed(NEW.organization_id,NEW.origin_id,NEW.source_entity_id,TG_OP='INSERT') IS NOT TRUE THEN$old$,
  $new$OR (public.p6one_hr_audit_action_source_allowed(NEW.organization_id,NEW.origin_id,NEW.source_entity_id,TG_OP='INSERT') IS NOT TRUE
       AND CASE WHEN TG_OP='UPDATE' AND current_user='postgres'
         THEN p6one_delivery.hr_audit_exact_capa_transition(OLD,NEW) IS NOT TRUE ELSE true END) THEN$new$)
 ) entries(signature,old_body,new_body) LOOP
   definition := pg_get_functiondef(item.signature::regprocedure);
   before_text := CASE WHEN reverse THEN item.new_body ELSE item.old_body END;
   after_text := CASE WHEN reverse THEN item.old_body ELSE item.new_body END;
   IF cardinality(string_to_array(definition,before_text))<>2 THEN
    RAISE EXCEPTION 'HR_AUDIT_EXACT_REVIEW_CONTRACT_CHANGED %',item.signature;
   END IF;
   EXECUTE replace(definition,before_text,after_text);
 END LOOP;
END
$patch$;
DROP FUNCTION p6one_delivery.hr_audit_exact_capa_transition(public.project_actions,public.project_actions);
DROP FUNCTION p6one_delivery.hr_audit_exact_capa_source(uuid,uuid,uuid);
DROP FUNCTION p6one_delivery.hr_audit_exact_capa_approval(uuid,uuid);
DROP FUNCTION p6one_delivery.hr_audit_legacy_allowed(uuid,boolean);
DROP FUNCTION p6one_delivery.hr_audit_exact_quality_allowed(uuid,uuid,boolean);
-- Preserve authority records after use. Once this scope has grants, keep its inert catalogue entry.
DELETE FROM public.canonical_scope_registry r WHERE scope_key='quality.audit_hr'
 AND NOT EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.scope_key=r.scope_key);
NOTIFY pgrst,'reload schema';
COMMIT;
