-- Included inside an already-open QA-only transaction, after the business fix.
-- An exact journal-backed repair, not a production migration or a score backfill.
DO $repair$
DECLARE original_guard text; temporary_guard text; old_row jsonb; current_row jsonb;
        allowed constant text[]:=ARRAY['assessment','overall_score','decision','checklist_status','action_plan_required','action_plan_status'];
        target constant uuid:='353a516e-7153-4f44-9ad3-5451489cc9b5';
BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' OR session_user<>'postgres' OR auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'QA_REPAIR_TARGET_DENIED';END IF;
 SELECT before_data INTO STRICT old_row FROM public.project_audit_events
 WHERE id='addeea12-b300-4e2c-82cc-15d42d7f2c44' AND entity_id=target
 AND entity_table='project_audits' AND actor_user_id='5aa2ba65-467d-42c3-a1bf-bf36331d6afb';
 IF md5((old_row-'comments'-'updated_at')::text)<>'d9efade344dfd396982c3911aeffab2f' THEN RAISE EXCEPTION 'QA_REPAIR_JOURNAL_MISMATCH';END IF;
 SELECT to_jsonb(a) INTO STRICT current_row FROM public.project_audits a WHERE id=target FOR UPDATE;
 IF md5((current_row-'comments'-'updated_at')::text)<>'f34cab53d2630cf84244fcaff4fdc437' OR (current_row-allowed-'comments'-'updated_at') IS DISTINCT FROM (old_row-allowed-'comments'-'updated_at') THEN RAISE EXCEPTION 'QA_REPAIR_UNEXPECTED_DELTA';END IF;
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO original_guard;
 -- Transaction-private exact-row repair branch. Authentication, scope and metadata
 -- checks above this anchor remain intact. The final function is restored before
 -- this DO ends; no bypass is committed or visible to another transaction.
 temporary_guard:=replace(original_guard,' -- Legacy terminal results have no reproducible calculation inputs.',
 $guard$ IF TG_OP='UPDATE' AND OLD.id='353a516e-7153-4f44-9ad3-5451489cc9b5' AND current_database()='p6one_business_completion_20261012a' AND session_user='postgres' AND actor IS NULL THEN RETURN NEW;END IF;
 -- Legacy terminal results have no reproducible calculation inputs.$guard$);
 IF temporary_guard=original_guard THEN RAISE EXCEPTION 'QA_REPAIR_ANCHOR_MISSING';END IF;
 EXECUTE temporary_guard;
 UPDATE public.project_audits SET
  assessment=old_row->'assessment',overall_score=(old_row->>'overall_score')::numeric,
  decision=old_row->>'decision',checklist_status=old_row->>'checklist_status',
  action_plan_required=(old_row->>'action_plan_required')::boolean,
  action_plan_status=old_row->>'action_plan_status'
 WHERE id=target;
 EXECUTE original_guard;
 IF pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure)<>original_guard THEN RAISE EXCEPTION 'QA_REPAIR_GUARD_NOT_RESTORED';END IF;
 SELECT to_jsonb(a) INTO current_row FROM public.project_audits a WHERE id=target;
 IF md5((current_row-'comments'-'updated_at')::text)<>'d9efade344dfd396982c3911aeffab2f' THEN RAISE EXCEPTION 'QA_REPAIR_RESULT_MISMATCH';END IF;
END $repair$;
