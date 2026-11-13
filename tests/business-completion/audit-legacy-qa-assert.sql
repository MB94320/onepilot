DO $assert$
DECLARE target constant uuid:='353a516e-7153-4f44-9ad3-5451489cc9b5';
        expected constant text[]:=ARRAY['action_plan_required','action_plan_status','assessment','checklist_status','decision','overall_score'];
        changed text[]; row_count integer; saved_audit public.project_audits;
BEGIN
 IF pg_temp.audit_qa_catalog_state() IS DISTINCT FROM (SELECT value FROM qa_catalog_before) THEN RAISE EXCEPTION 'QA_UNEXPECTED_CATALOG_OR_BUSINESS_CHANGE';END IF;
 IF EXISTS(SELECT 1 FROM qa_audits_before b FULL JOIN public.project_audits a ON a.id=b.id WHERE coalesce(a.id,b.id)<>target AND to_jsonb(a) IS DISTINCT FROM b.value) THEN RAISE EXCEPTION 'QA_OTHER_AUDIT_CHANGED';END IF;
 SELECT array_agg(k ORDER BY k) INTO changed FROM qa_audits_before b JOIN public.project_audits a USING(id),LATERAL jsonb_object_keys(to_jsonb(a)) k WHERE b.id=target AND to_jsonb(a)->k IS DISTINCT FROM b.value->k;
 IF changed IS DISTINCT FROM expected THEN RAISE EXCEPTION 'QA_UNEXPECTED_RESTORED_FIELDS: %',changed;END IF;
 IF EXISTS(SELECT 1 FROM qa_events_before b LEFT JOIN public.project_audit_events e USING(id) WHERE to_jsonb(e) IS DISTINCT FROM b.value) THEN RAISE EXCEPTION 'QA_HISTORY_REWRITTEN';END IF;
 SELECT count(*) INTO row_count FROM public.project_audit_events e LEFT JOIN qa_events_before b USING(id) WHERE b.id IS NULL;
 IF row_count<>1 OR EXISTS(SELECT 1 FROM public.project_audit_events e LEFT JOIN qa_events_before b USING(id) WHERE b.id IS NULL AND (e.entity_id<>target OR e.entity_table<>'project_audits' OR e.action<>'update' OR e.actor_user_id IS NOT NULL)) THEN RAISE EXCEPTION 'QA_UNEXPECTED_REPAIR_AUDIT';END IF;
 -- Refresh cannot recalculate this historical terminal result, even when called.
 SELECT * INTO saved_audit FROM public.project_audits WHERE id=target;
 PERFORM public.refresh_project_audit_score(target);
 IF (SELECT to_jsonb(p) FROM public.project_audits p WHERE id=target)<>to_jsonb(saved_audit) THEN RAISE EXCEPTION 'QA_TERMINAL_REFRESH_CHANGED_RESULT';END IF;
 -- Direct result and workflow tampering still fail; the subtransaction rolls back.
 BEGIN
  UPDATE public.project_audits SET overall_score=0 WHERE id=target;
  RAISE EXCEPTION 'QA_RESULT_TAMPERING_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'AUDIT_LEGACY_RESULT_IMMUTABLE' THEN RAISE;END IF;
 END;
 BEGIN
  UPDATE public.project_audits SET status='planned' WHERE id=target;
  RAISE EXCEPTION 'QA_STATUS_DOWNGRADE_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'AUDIT_LEGACY_RESULT_IMMUTABLE' THEN RAISE;END IF;
 END;
 RAISE NOTICE 'PASS: only AST-AUD-2026-03 six exact result fields restored; history, other audits, NOVA, roles, memberships, ACL and RLS unchanged';
END $assert$;
SELECT a.audit_number,k AS restored_field,b.value->k AS before,a.value->k AS after
FROM qa_audits_before b JOIN (SELECT id,audit_number,to_jsonb(p) value FROM public.project_audits p) a USING(id),LATERAL jsonb_object_keys(a.value) k
WHERE a.id='353a516e-7153-4f44-9ad3-5451489cc9b5' AND a.value->k IS DISTINCT FROM b.value->k ORDER BY k;
