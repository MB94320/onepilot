-- Canonical exact audit-object scope. Installation records no grant and changes no actor.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';

INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
VALUES ('quality.audit_hr','Audit RH exact',true);

CREATE FUNCTION p6one_delivery.hr_audit_exact_quality_allowed(p_tenant uuid,p_audit uuid,p_approve boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $function$
DECLARE
 actor uuid := auth.uid();
 permission text;
BEGIN
 IF p_tenant IS NULL OR p_audit IS NULL OR actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR p6one_commercial.feature_entitled(p_tenant,'feature.quality_advanced') IS NOT TRUE
  OR NOT EXISTS (SELECT FROM public.project_audits WHERE organization_id=p_tenant AND id=p_audit
    AND project_id IS NULL AND template_id='P6ONE_HR_AUDIT' AND archived_at IS NULL)
  OR (p_approve AND public.p6one_authorize(p_tenant,'quality','WRITE','tenant',NULL) IS NOT TRUE)
 THEN RETURN false; END IF;

 FOREACH permission IN ARRAY CASE WHEN p_approve THEN ARRAY['READ','APPROVE'] ELSE ARRAY['READ'] END LOOP
  IF public.p6one_authorize(p_tenant,'quality',permission,'tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'quality',permission,'quality.audit_hr',p_audit) IS NOT TRUE
   OR NOT EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant
    AND g.user_id=actor AND g.module_key='quality' AND g.permission_key=permission
    AND g.scope_key='quality.audit_hr' AND g.scope_id=p_audit AND g.effect='allow'
    AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
    AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp()))
  THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_exact_quality_allowed(uuid,uuid,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_delivery.hr_audit_legacy_allowed(p_tenant uuid,p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $function$
BEGIN
 PERFORM p6one_delivery.require_hr_audit_access(p_tenant,p_write);
 RETURN true;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_legacy_allowed(uuid,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_delivery.hr_audit_exact_capa_approval(p_tenant uuid,p_audit uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $function$
 SELECT p6one_delivery.hr_audit_exact_quality_allowed(p_tenant,p_audit,true)
  AND public.p6_feature_authorized(p_tenant,'quality.capa','READ') IS TRUE
  AND public.p6_feature_authorized(p_tenant,'quality.capa','WRITE') IS TRUE
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_exact_capa_approval(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_delivery.hr_audit_exact_capa_source(p_tenant uuid,p_audit uuid,p_question uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $function$
 SELECT p6one_delivery.hr_audit_exact_capa_approval(p_tenant,p_audit) AND EXISTS (
  SELECT FROM public.project_audits a JOIN public.project_audit_responses r
   ON r.organization_id=a.organization_id AND r.audit_id=a.id AND r.project_id IS NULL AND r.archived_at IS NULL
  WHERE a.organization_id=p_tenant AND a.id=p_audit AND a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT'
   AND a.archived_at IS NULL AND a.status NOT IN ('completed','cancelled') AND a.workflow_stage NOT IN ('validated','closed')
   AND r.question_id=p_question
 )
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_exact_capa_source(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_delivery.hr_audit_exact_capa_transition(p_previous public.project_actions,p_next public.project_actions)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $function$
 SELECT p_previous.project_id IS NULL AND p_previous.origin_type='audit'
  AND p_previous.source_entity_type='audit_response' AND p_previous.action_category='corrective'
  AND p_previous.archived_at IS NULL AND p_previous.status IN ('done','completed')
  AND p_next.effectiveness_status IN ('effective','ineffective')
  AND p_next.effectiveness_status IS DISTINCT FROM p_previous.effectiveness_status
  AND (p_next.effectiveness_status='effective' AND p_next.status='closed'
       OR p_next.effectiveness_status='ineffective' AND p_next.status=p_previous.status)
  AND (to_jsonb(p_previous)-ARRAY['status','effectiveness_status','effectiveness_review_date','effectiveness_comment','updated_at'])
      = (to_jsonb(p_next)-ARRAY['status','effectiveness_status','effectiveness_review_date','effectiveness_comment','updated_at'])
  AND p6one_delivery.hr_audit_exact_capa_source(p_previous.organization_id,p_previous.origin_id,p_previous.source_entity_id)
  AND p6one_hr_audit_action_owner_private.can_review(p_previous) IS TRUE
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_exact_capa_transition(public.project_actions,public.project_actions)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE
 reverse boolean := false;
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
NOTIFY pgrst,'reload schema';
COMMIT;
