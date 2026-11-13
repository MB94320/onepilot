-- Business immutability only. No role, grant, owner, ACL, policy or service change.
BEGIN;
DO $migration$
DECLARE body text; anchor text;
BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 anchor:=' IF TG_OP=''UPDATE'' AND OLD.workflow_stage IN (''validated'',''closed'') THEN result:=OLD.assessment;NEW.previous_score:=OLD.previous_score;';
 IF position(anchor IN body)=0 OR position('AUDIT_LEGACY_RESULT_IMMUTABLE' IN body)>0 THEN RAISE EXCEPTION 'AUDIT_LEGACY_GUARD_ANCHOR_MISSING';END IF;
 body:=replace(body,anchor,$guard$
 -- Legacy terminal results have no reproducible calculation inputs. Metadata is
 -- amendable and audited, never a request to regenerate their historical result.
 IF TG_OP='UPDATE' AND OLD.status='completed' AND OLD.workflow_stage NOT IN ('validated','closed') THEN
  IF (to_jsonb(NEW)-ARRAY['comments','audit_date','auditor_name','responsible_employee_id','responsible_name','audit_title','audit_scope','auditee_employee_ids','external_auditees','updated_at'])
     IS DISTINCT FROM
     (to_jsonb(OLD)-ARRAY['comments','audit_date','auditor_name','responsible_employee_id','responsible_name','audit_title','audit_scope','auditee_employee_ids','external_auditees','updated_at'])
  THEN RAISE EXCEPTION 'AUDIT_LEGACY_RESULT_IMMUTABLE';END IF;
  RETURN NEW;
 END IF;
$guard$||anchor);
 EXECUTE body;

 SELECT pg_get_functiondef('public.refresh_project_audit_score(uuid)'::regprocedure) INTO body;
 anchor:='WHERE id=target_audit_id AND workflow_stage NOT IN (''validated'',''closed'');';
 IF position(anchor IN body)=0 THEN RAISE EXCEPTION 'AUDIT_LEGACY_REFRESH_ANCHOR_MISSING';END IF;
 body:=replace(body,anchor,'WHERE id=target_audit_id AND workflow_stage NOT IN (''validated'',''closed'') AND status<>''completed'';');
 EXECUTE body;

 SELECT pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure) INTO body;
 anchor:='IF a.workflow_stage IN (''validated'',''closed'') THEN';
 IF position(anchor IN body)=0 THEN RAISE EXCEPTION 'AUDIT_LEGACY_RESPONSE_ANCHOR_MISSING';END IF;
 body:=replace(body,anchor,'IF a.status=''completed'' OR a.workflow_stage IN (''validated'',''closed'') THEN');
 EXECUTE body;
END $migration$;
NOTIFY pgrst, 'reload schema';
COMMIT;
