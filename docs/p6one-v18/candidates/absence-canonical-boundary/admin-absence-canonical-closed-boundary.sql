-- Canonical application RPCs on the hosted schema while existing RLS stays closed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $absence_contract$
BEGIN
 IF to_regclass('public.hr_absence_requests') IS NULL OR to_regclass('public.hr_absence_approvals') IS NULL
    OR to_regprocedure('auth.uid()') IS NULL
    OR NOT EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='p6one_authorize' AND p.prorettype='boolean'::regtype
      AND has_function_privilege('authenticated',p.oid,'EXECUTE')
      AND p.pronargs-p.pronargdefaults<=3 AND p.pronargs>=3
      AND p.proargtypes[0]='uuid'::regtype AND p.proargtypes[1]='text'::regtype AND p.proargtypes[2]='text'::regtype)
    OR to_regprocedure('public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb)') IS NOT NULL OR to_regprocedure('public.p6one_hr_decide_absence(uuid,timestamptz,text,text)') IS NOT NULL
 THEN RAISE EXCEPTION 'ABSENCE_CONTRACT_DEPENDENCY_MISMATCH'; END IF;

 IF EXISTS(SELECT FROM pg_class c
      WHERE c.oid IN ('public.hr_absence_requests'::regclass,'public.hr_absence_approvals'::regclass)
        AND (NOT c.relrowsecurity OR c.relforcerowsecurity
         OR NOT has_table_privilege('authenticated',c.oid,'SELECT')
         OR NOT has_table_privilege('authenticated',c.oid,'INSERT')
         OR NOT has_table_privilege('authenticated',c.oid,'UPDATE')))
    OR EXISTS(SELECT FROM pg_policy p WHERE p.polrelid IN
      ('public.hr_absence_requests'::regclass,'public.hr_absence_approvals'::regclass))
 THEN RAISE EXCEPTION 'ABSENCE_CONTRACT_RLS_MISMATCH'; END IF;

 IF EXISTS (
  SELECT FROM (VALUES
   ('id','uuid'),('organization_id','uuid'),('employee_id','uuid'),('absence_type_id','uuid'),
   ('balance_id','uuid'),('manager_employee_id','uuid'),('start_date','date'),('end_date','date'),
   ('start_period','text'),('end_period','text'),('status','text'),('requested_amount','numeric'),
   ('reason','text'),('employee_comment','text'),('document_url','text'),('document_name','text'),
   ('manager_comment','text'),('hr_comment','text'),('is_archived','boolean'),('updated_at','timestamptz')
  ) expected(column_name,type_name)
  WHERE NOT EXISTS(SELECT FROM pg_attribute a WHERE a.attrelid='public.hr_absence_requests'::regclass
    AND a.attname=expected.column_name AND a.atttypid=to_regtype(expected.type_name) AND NOT a.attisdropped)
 ) THEN RAISE EXCEPTION 'ABSENCE_CONTRACT_COLUMNS_MISMATCH'; END IF;

 IF (SELECT count(*) FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_requests'::regclass
     AND NOT t.tgisinternal AND t.tgenabled IN ('O','A'))<>9
    OR (SELECT count(DISTINCT md5(replace(p.prosrc,chr(13),''))) FROM pg_trigger t
      JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid='public.hr_absence_requests'::regclass AND NOT t.tgisinternal AND t.tgenabled IN ('O','A')
        AND md5(replace(p.prosrc,chr(13),'')) IN (
         'c162bdd98b43077b639026f94de845eb','546ca48bc70dd67bb13babe51cb8c20c','5382f5c97e8d7e75dc22bf81328847cb',
         '758f6c5f2c007c793c55348b52f3f2e2','9b1889f56258bf9d6554213c05019c76','975412d6730df2175ae66c6af05d6af4',
         '0ebd4f84711d4c92a5a392df6c4bc87c','d012f89ff846360fad37ddd7d4c398f8','f0d9a5d0f6aac5b24e0b4362c13fdc5c'
        ))<>9
    OR EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_approvals'::regclass AND NOT t.tgisinternal)
 THEN RAISE EXCEPTION 'ABSENCE_CONTRACT_TRIGGERS_MISMATCH'; END IF;
END
$absence_contract$;
DO $change$
DECLARE
 expected record;
 routine regprocedure;
 definition text;
 body text;
 anchor constant text:=replace($anchor$
  -- NEXA_UNPAID_BALANCE_EXCEPTION: the only synthetic unpaid booking at this scope.
  IF TG_OP IN ('INSERT','UPDATE') AND NEW.id='da8206a6-b267-4837-b309-7d3bbfd271f7'
     AND NEW.organization_id='d3600000-0000-4000-8002-000000000000'
     AND NEW.employee_id='0196edd0-6c0e-47e2-9cb9-8ff494f9b806'
     AND NEW.start_date=DATE '2027-03-03' AND NEW.end_date=DATE '2027-03-03'
     AND NEW.balance_id IS NULL
     AND EXISTS(SELECT 1 FROM public.hr_absence_types t WHERE t.id=NEW.absence_type_id
       AND t.organization_id=NEW.organization_id AND t.code='SANS_SOLDE' AND t.is_paid=false)
  THEN RETURN NEW; END IF;
$anchor$,chr(13),'');
 guard constant text:=replace($guard$
  -- An unpaid operational absence with no linked or existing entitlement cannot affect balances.
  -- Both transition states matter. Unknown, paid, statutory and linked cases keep the original action.
  IF TG_OP IN ('INSERT','UPDATE','DELETE') AND NOT EXISTS (
   SELECT FROM unnest(CASE TG_OP
    WHEN 'INSERT' THEN ARRAY[NEW::public.hr_absence_requests]
    WHEN 'DELETE' THEN ARRAY[OLD::public.hr_absence_requests]
    ELSE ARRAY[OLD::public.hr_absence_requests,NEW::public.hr_absence_requests]
   END) AS changed
   WHERE changed.balance_id IS NOT NULL OR NOT EXISTS (
    SELECT FROM public.hr_absence_types t
    WHERE t.id=changed.absence_type_id AND t.organization_id=changed.organization_id
      AND changed.employee_id IS NOT NULL AND t.is_active IS TRUE AND t.is_paid IS FALSE
      AND t.category IN ('other','unpaid_leave')
      AND t.code NOT IN ('CP','RTT_EMPLOYE','RTT_EMPLOYEUR')
      AND NOT EXISTS(SELECT FROM public.hr_absence_balances b
       WHERE b.organization_id=changed.organization_id AND b.employee_id=changed.employee_id
         AND b.absence_type_id=changed.absence_type_id)
   )
  ) THEN RETURN coalesce(NEW,OLD); END IF;
$guard$,chr(13),'');
 current_fragment text;
 replacement text;
 original_body text;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
  ('public.hr_absence_recalculate_balances_trigger_v5_8()','c162bdd98b43077b639026f94de845eb'),
  ('public.sync_hr_absence_request_balance()','546ca48bc70dd67bb13babe51cb8c20c'),
  ('public.ensure_hr_absence_balance(uuid)','3287254fb780dc9260b5fbdb04721527'),
  ('public.recalculate_hr_absence_balances_v5_8(uuid)','d77a5f866c0950dcac4d5bf9940c834d')
 ) AS p(signature,digest)
 LOOP
  routine:=to_regprocedure(expected.signature);
  SELECT replace(prosrc,chr(13),'') INTO body FROM pg_proc WHERE oid=routine;
  IF routine IS NULL OR body IS NULL THEN RAISE EXCEPTION 'ABSENCE_BALANCE_ROUTINE_MISSING %',expected.signature; END IF;
  current_fragment:=anchor;
  replacement:=anchor||guard;
  original_body:=body;
  IF md5(original_body) IS DISTINCT FROM expected.digest
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_DEFINITION_MISMATCH %',expected.signature; END IF;

  IF expected.signature NOT IN ('public.hr_absence_recalculate_balances_trigger_v5_8()','public.sync_hr_absence_request_balance()') THEN CONTINUE; END IF;
  
  IF NOT EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_requests'::regclass
   AND t.tgfoid=routine AND NOT t.tgisinternal AND t.tgenabled IN ('O','A')
   AND t.tgtype & 1=1 AND t.tgtype & 2=0 AND t.tgtype & 28<>0)
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_TRIGGER_BINDING_MISMATCH %',expected.signature; END IF;
  IF cardinality(string_to_array(body,current_fragment)) IS DISTINCT FROM 2
   OR strpos(body,guard)>0
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_PATCH_BOUNDARY_MISMATCH %',expected.signature; END IF;
  definition:=replace(pg_get_functiondef(routine),chr(13),'');
  EXECUTE replace(definition,current_fragment,replacement);
  SELECT replace(prosrc,chr(13),'') INTO body FROM pg_proc WHERE oid=routine;
  IF md5(replace(body,replacement,current_fragment)) IS DISTINCT FROM expected.digest
   OR cardinality(string_to_array(body,replacement)) IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_PATCH_POSTCHECK_FAILED %',expected.signature; END IF;
 END LOOP;
END
$change$;

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND (c.convalidated OR EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated'))
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','updated','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));
 
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;
DO $trigger_bindings$
DECLARE
 expected record;
 matches name[];
BEGIN

 IF has_schema_privilege('authenticated','public','CREATE') OR has_schema_privilege('anon','public','CREATE')
 OR EXISTS(SELECT FROM pg_proc p WHERE p.oid IN ('public.ensure_hr_absence_balance(uuid)'::regprocedure,'public.sync_hr_absence_request_balance()'::regprocedure) AND p.prosecdef)
 OR EXISTS(SELECT FROM (VALUES
   ('public.get_hr_absence_entitlement_rule(uuid,uuid,uuid)','4fdb17787f63dafb63f55024270ec0b9'),
   ('public.recalculate_hr_absence_balance(uuid)','b5bc66627355a2625124205b3bea084d')
  ) dependency(signature,body_md5) WHERE NOT EXISTS(SELECT FROM pg_proc p
    WHERE p.oid=to_regprocedure(dependency.signature) AND NOT p.prosecdef
      AND md5(replace(p.prosrc,chr(13),''))=dependency.body_md5))
 OR NOT EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_requests'::regclass
    AND t.tgname='hr_absence_requests_sync_balance' AND t.tgenabled='O' AND t.tgtype=29
    AND t.tgfoid='public.sync_hr_absence_request_balance()'::regprocedure
    AND ARRAY(SELECT a.attname::text FROM pg_attribute a WHERE a.attrelid=t.tgrelid AND a.attnum=ANY(t.tgattr) ORDER BY a.attname)
      = ARRAY['absence_type_id','employee_id','is_archived','requested_amount','start_date','status'])
    OR to_regprocedure('public.p6one_hr_absence_boundary()') IS NOT NULL
    OR to_regprocedure('public.p6one_hr_absence_canonical_audit()') IS NOT NULL
    OR EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_requests'::regclass
      AND t.tgname IN ('zz_rh_absence_boundary','p6one_hr_absence_canonical_audit'))
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_BOUNDARY_PREREQUISITES'; END IF;
 IF EXISTS (
  SELECT FROM (VALUES
   ('hr_absence_requests','created_at','timestamptz'),('hr_absence_requests','created_by','uuid'),
   ('hr_absence_requests','updated_by','uuid'),('hr_absence_requests','submitted_at','timestamptz'),
   ('hr_absence_requests','manager_reviewed_at','timestamptz'),('hr_absence_requests','manager_reviewed_by','uuid'),
   ('hr_absence_requests','hr_reviewed_at','timestamptz'),('hr_absence_requests','hr_reviewed_by','uuid'),
   ('hr_absence_requests','approved_at','timestamptz'),('hr_absence_requests','rejected_at','timestamptz'),
   ('hr_absence_requests','cancelled_at','timestamptz'),('hr_absence_requests','archived_at','timestamptz'),
   ('hr_absence_requests','archived_by','uuid'),('hr_employees','user_id','uuid'),
   ('hr_absence_balances','period_start','date'),('hr_absence_balances','period_end','date'),
   ('hr_absence_approvals','organization_id','uuid'),('hr_absence_approvals','request_id','uuid'),
   ('hr_absence_approvals','action','text'),('hr_absence_approvals','previous_status','text'),
   ('hr_absence_approvals','next_status','text'),('hr_absence_approvals','actor_user_id','uuid'),
   ('hr_absence_approvals','actor_employee_id','uuid'),('hr_absence_approvals','actor_role','text'),
   ('hr_absence_approvals','comment','text')
  ) expected_column(table_name,column_name,type_name)
  WHERE NOT EXISTS(SELECT FROM pg_attribute a WHERE a.attrelid=to_regclass('public.'||expected_column.table_name)
    AND a.attname=expected_column.column_name AND a.atttypid=to_regtype(expected_column.type_name) AND NOT a.attisdropped)
 ) THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_BOUNDARY_COLUMNS_MISMATCH'; END IF;

 FOR expected IN SELECT * FROM (VALUES
  ('historical_audit','5382f5c97e8d7e75dc22bf81328847cb'),('historical_workflow_dates','975412d6730df2175ae66c6af05d6af4')
 ) AS x(label,body_md5)
 LOOP
  SELECT array_agg(t.tgname) INTO matches
  FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
  WHERE t.tgrelid='public.hr_absence_requests'::regclass AND NOT t.tgisinternal AND t.tgenabled='O'
    AND md5(replace(p.prosrc,chr(13),''))=expected.body_md5;
  IF cardinality(matches) IS DISTINCT FROM 1
  THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_LEGACY_TRIGGER_MISMATCH %',expected.label; END IF;
  EXECUTE format('ALTER TABLE public.hr_absence_requests DISABLE TRIGGER %I',matches[1]);
 END LOOP;
END
$trigger_bindings$;
CREATE FUNCTION public.p6one_hr_absence_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE subject_user uuid; kind public.hr_absence_types; actor_employee uuid; call_stack text; callers text; origin text; query_start integer;
BEGIN
 -- A balance write must originate in the known invoker RPC or its exact nested sync path.
 IF (TG_OP='INSERT' AND NEW.balance_id IS NOT NULL)
    OR (TG_OP='UPDATE' AND NEW.balance_id IS DISTINCT FROM OLD.balance_id) THEN
  GET DIAGNOSTICS call_stack=PG_CONTEXT;
  call_stack:=replace(call_stack,chr(13),'');
  call_stack:=substr(call_stack,strpos(call_stack,chr(10))+1);
  query_start:=strpos(call_stack,'"');
  IF query_start=0 OR strpos(left(call_stack,query_start-1),chr(10))>0
  THEN RAISE EXCEPTION 'RH_ABSENCE_BALANCE_ORIGIN_REQUIRED' USING ERRCODE='42501'; END IF;
  call_stack:=substr(call_stack,query_start+1);
  -- Match the complete static SQL and the immediately adjacent function frames.
  -- Function signatures are stable here; frame wording and line numbers are ignored.
  origin:=replace($synclink$update public.hr_absence_requests
  set balance_id =
    selected_balance_id
  where id = target_request_id
    and balance_id is distinct from
      selected_balance_id$synclink$,chr(13),'')||'"'||chr(10);
  IF TG_OP='UPDATE' AND pg_trigger_depth()=2 AND NEW.balance_id IS NOT NULL
     AND starts_with(call_stack,origin) THEN
   callers:=substr(call_stack,char_length(origin)+1);
   IF split_part(callers,chr(10),1) ~ '(^|[[:space:]])(public[.])?ensure_hr_absence_balance[(]uuid[)]([[:space:]]|$)'
      AND split_part(callers,chr(10),2) ~ '(^|[[:space:]])(public[.])?sync_hr_absence_request_balance[(][)]([[:space:]]|$)'
      AND (to_jsonb(NEW)-ARRAY['balance_id','updated_at'])=(to_jsonb(OLD)-ARRAY['balance_id','updated_at'])
      AND EXISTS(SELECT FROM public.hr_absence_balances b
          WHERE b.id=NEW.balance_id AND b.organization_id=OLD.organization_id AND b.employee_id=OLD.employee_id
            AND b.absence_type_id=OLD.absence_type_id AND OLD.start_date BETWEEN b.period_start AND b.period_end)
   THEN RETURN NEW; END IF;
  END IF;
  IF TG_OP='INSERT' THEN origin:=replace($rpcinsert$INSERT INTO public.hr_absence_requests(id,organization_id,employee_id,absence_type_id,balance_id,manager_employee_id,start_date,end_date,start_period,end_period,reason,employee_comment,document_url,document_name,status,requested_amount)
  VALUES(p_id,p_organization_id,body.employee_id,body.absence_type_id,body.balance_id,body.manager_employee_id,body.start_date,body.end_date,coalesce(body.start_period,'full_day'),coalesce(body.end_period,'full_day'),body.reason,body.employee_comment,body.document_url,body.document_name,coalesce(body.status,'draft'),0)$rpcinsert$,chr(13),'')||'"'||chr(10);
  ELSE origin:=replace($rpcupdate$UPDATE public.hr_absence_requests SET employee_id=body.employee_id,absence_type_id=body.absence_type_id,balance_id=body.balance_id,manager_employee_id=body.manager_employee_id,start_date=body.start_date,end_date=body.end_date,start_period=body.start_period,end_period=body.end_period,reason=body.reason,employee_comment=body.employee_comment,document_url=body.document_url,document_name=body.document_name,status=body.status WHERE id=p_id AND organization_id=p_organization_id$rpcupdate$,chr(13),'')||'"'||chr(10); END IF;
  IF pg_trigger_depth()<>1 OR NOT starts_with(call_stack,origin)
     OR split_part(substr(call_stack,char_length(origin)+1),chr(10),1)
        !~ '(^|[[:space:]])(public[.])?p6one_hr_save_absence[(]uuid,[[:space:]]*uuid,[[:space:]]*(timestamp with time zone|timestamptz),[[:space:]]*jsonb[)]([[:space:]]|$)'
  THEN RAISE EXCEPTION 'RH_ABSENCE_BALANCE_ORIGIN_REQUIRED' USING ERRCODE='42501'; END IF;
 END IF;
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_WRITE_DENIED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||NEW.employee_id::text||'absence',0));
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 SELECT * INTO kind FROM public.hr_absence_types WHERE id=NEW.absence_type_id AND organization_id=NEW.organization_id AND is_active;
 IF NOT FOUND OR NEW.manager_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.manager_employee_id AND organization_id=NEW.organization_id) OR NEW.balance_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_absence_balances WHERE id=NEW.balance_id AND organization_id=NEW.organization_id AND employee_id=NEW.employee_id AND absence_type_id=NEW.absence_type_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status NOT IN('draft','submitted') THEN RAISE EXCEPTION 'RH_ABSENCE_INITIAL_STATE_REQUIRED'; END IF;
  NEW.created_by:=auth.uid();NEW.created_at:=clock_timestamp();NEW.manager_reviewed_at:=NULL;NEW.manager_reviewed_by:=NULL;NEW.hr_reviewed_at:=NULL;NEW.hr_reviewed_by:=NULL;NEW.approved_at:=NULL;NEW.rejected_at:=NULL;NEW.cancelled_at:=NULL;NEW.is_archived:=false;NEW.archived_at:=NULL;NEW.archived_by:=NULL;
  NEW.submitted_at:=CASE WHEN NEW.status='submitted' THEN clock_timestamp() END;
 ELSE
  IF NEW.id<>OLD.id OR NEW.employee_id<>OLD.employee_id OR NEW.organization_id<>OLD.organization_id OR NEW.created_at<>OLD.created_at OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'RH_ABSENCE_IDENTITY_IMMUTABLE'; END IF;
  IF ROW(NEW.submitted_at,NEW.manager_reviewed_at,NEW.manager_reviewed_by,NEW.hr_reviewed_at,NEW.hr_reviewed_by,NEW.approved_at,NEW.rejected_at,NEW.cancelled_at,NEW.archived_at,NEW.archived_by) IS DISTINCT FROM ROW(OLD.submitted_at,OLD.manager_reviewed_at,OLD.manager_reviewed_by,OLD.hr_reviewed_at,OLD.hr_reviewed_by,OLD.approved_at,OLD.rejected_at,OLD.cancelled_at,OLD.archived_at,OLD.archived_by) THEN RAISE EXCEPTION 'RH_ABSENCE_SERVER_EVIDENCE_ONLY'; END IF;
  IF OLD.status NOT IN('draft','rejected') AND (to_jsonb(NEW)-ARRAY['status','manager_comment','hr_comment','updated_by','updated_at','is_archived']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','manager_comment','hr_comment','updated_by','updated_at','is_archived']) THEN RAISE EXCEPTION 'RH_ABSENCE_SUBMITTED_IMMUTABLE'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
   IF NEW.status IN('manager_approved','approved','rejected') THEN
    IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources',CASE WHEN NEW.status='approved' THEN 'APPROVE' ELSE 'VALIDATE' END) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_INDEPENDENT_AUTHORITY_REQUIRED'; END IF;
   END IF;
   IF NEW.status='manager_approved' THEN NEW.manager_reviewed_at:=clock_timestamp();NEW.manager_reviewed_by:=auth.uid();END IF;
   IF NEW.status='approved' THEN
    IF kind.requires_manager_approval AND OLD.manager_reviewed_at IS NULL THEN RAISE EXCEPTION 'RH_ABSENCE_MANAGER_EVIDENCE_REQUIRED'; END IF;
    NEW.hr_reviewed_at:=clock_timestamp();NEW.hr_reviewed_by:=auth.uid();NEW.approved_at:=clock_timestamp();
   END IF;
   IF NEW.status='submitted' THEN NEW.submitted_at:=clock_timestamp();END IF;
   IF NEW.status='rejected' THEN NEW.rejected_at:=clock_timestamp();END IF;
   IF NEW.status='cancelled' THEN
    IF (OLD.status='approved' OR subject_user IS DISTINCT FROM auth.uid()) AND NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_CANCEL_AUTHORITY_REQUIRED'; END IF;
    NEW.cancelled_at:=clock_timestamp();
   END IF;
   IF NEW.status='draft' THEN NEW.submitted_at:=NULL;NEW.manager_reviewed_at:=NULL;NEW.manager_reviewed_by:=NULL;NEW.hr_reviewed_at:=NULL;NEW.hr_reviewed_by:=NULL;NEW.approved_at:=NULL;NEW.rejected_at:=NULL;END IF;
  ELSIF ROW(NEW.manager_comment,NEW.hr_comment) IS DISTINCT FROM ROW(OLD.manager_comment,OLD.hr_comment) THEN RAISE EXCEPTION 'RH_ABSENCE_COMMENT_REQUIRES_DECISION'; END IF;
  IF NEW.is_archived IS DISTINCT FROM OLD.is_archived THEN
   IF NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_ARCHIVE_AUTHORITY_REQUIRED'; END IF;
   NEW.archived_at:=CASE WHEN NEW.is_archived THEN clock_timestamp() END;NEW.archived_by:=CASE WHEN NEW.is_archived THEN auth.uid() END;
   IF NEW.is_archived AND NEW.status IN('submitted','manager_approved','approved') AND NEW.end_date>=CURRENT_DATE THEN RAISE EXCEPTION 'RH_ABSENCE_CANCEL_BEFORE_ARCHIVE'; END IF;
  END IF;
 END IF;
 IF NEW.status='submitted' AND kind.requires_document AND nullif(btrim(NEW.document_url),'') IS NULL THEN RAISE EXCEPTION 'RH_ABSENCE_DOCUMENT_REQUIRED'; END IF;
 IF NEW.status IN('submitted','manager_approved','approved') AND NEW.requested_amount<=0 THEN RAISE EXCEPTION 'RH_ABSENCE_NO_WORKING_QUANTITY'; END IF;
 IF NOT NEW.is_archived AND NEW.status NOT IN('cancelled','rejected') AND EXISTS(SELECT 1 FROM public.hr_absence_requests r WHERE r.id<>NEW.id AND r.organization_id=NEW.organization_id AND r.employee_id=NEW.employee_id AND r.absence_type_id=NEW.absence_type_id AND r.start_date=NEW.start_date AND r.end_date=NEW.end_date AND r.start_period=NEW.start_period AND r.end_period=NEW.end_period AND NOT r.is_archived AND r.status NOT IN('cancelled','rejected')) THEN RAISE EXCEPTION 'RH_ABSENCE_DUPLICATE'; END IF;
 NEW.updated_by:=auth.uid();NEW.updated_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE FUNCTION public.p6one_hr_absence_canonical_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE event_action text; person uuid;
BEGIN
 IF TG_OP='INSERT' THEN event_action:=CASE WHEN NEW.status='submitted' THEN 'submitted' ELSE 'created' END;
 ELSIF NEW.is_archived IS DISTINCT FROM OLD.is_archived THEN event_action:=CASE WHEN NEW.is_archived THEN 'archive' ELSE 'restore' END;
 ELSIF NEW.status IS DISTINCT FROM OLD.status THEN event_action:=CASE NEW.status WHEN 'manager_approved' THEN 'manager_approve' WHEN 'approved' THEN 'hr_approve' WHEN 'rejected' THEN 'reject' WHEN 'cancelled' THEN 'cancel' WHEN 'draft' THEN 'created' ELSE 'submitted' END;
 ELSE event_action:='updated';END IF;
 SELECT id INTO person FROM public.hr_employees WHERE organization_id=NEW.organization_id AND user_id=auth.uid();
 INSERT INTO public.hr_absence_approvals(organization_id,request_id,action,previous_status,next_status,actor_user_id,actor_employee_id,actor_role,comment)
 VALUES(NEW.organization_id,NEW.id,event_action,CASE WHEN TG_OP='UPDATE' THEN OLD.status END,NEW.status,auth.uid(),person,'canonical_resources_authority',CASE WHEN NEW.status='manager_approved' THEN NEW.manager_comment WHEN NEW.status IN('approved','rejected') THEN NEW.hr_comment END);
 RETURN NEW;
END $$;

ALTER FUNCTION public.p6one_hr_absence_canonical_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_absence_boundary(),public.p6one_hr_absence_canonical_audit() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER zz_rh_absence_boundary BEFORE INSERT OR UPDATE ON public.hr_absence_requests
 FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_absence_boundary();
CREATE TRIGGER p6one_hr_absence_canonical_audit AFTER INSERT OR UPDATE ON public.hr_absence_requests
 FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_absence_canonical_audit();
CREATE FUNCTION public.p6one_hr_save_absence(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE existing public.hr_absence_requests; body public.hr_absence_requests; affected integer;
 allowed constant text[]:=ARRAY['employee_id','absence_type_id','balance_id','manager_employee_id','start_date','end_date','start_period','end_period','reason','employee_comment','document_url','document_name','status'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_WRITE_DENIED'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'RH_ABSENCE_FIELDS_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_id::text,0));
 SELECT * INTO existing FROM public.hr_absence_requests WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
 IF FOUND THEN
  IF p_expected_updated_at IS NULL OR existing.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_ABSENCE_CONCURRENT_UPDATE'; END IF;
  IF existing.status NOT IN('draft','rejected') THEN RAISE EXCEPTION 'RH_ABSENCE_SUBMITTED_IMMUTABLE'; END IF;
  body:=jsonb_populate_record(existing,p_values);
  UPDATE public.hr_absence_requests SET employee_id=body.employee_id,absence_type_id=body.absence_type_id,balance_id=body.balance_id,manager_employee_id=body.manager_employee_id,start_date=body.start_date,end_date=body.end_date,start_period=body.start_period,end_period=body.end_period,reason=body.reason,employee_comment=body.employee_comment,document_url=body.document_url,document_name=body.document_name,status=body.status WHERE id=p_id AND organization_id=p_organization_id;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'RH_ABSENCE_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(NULL::public.hr_absence_requests,p_values);
  INSERT INTO public.hr_absence_requests(id,organization_id,employee_id,absence_type_id,balance_id,manager_employee_id,start_date,end_date,start_period,end_period,reason,employee_comment,document_url,document_name,status,requested_amount)
  VALUES(p_id,p_organization_id,body.employee_id,body.absence_type_id,body.balance_id,body.manager_employee_id,body.start_date,body.end_date,coalesce(body.start_period,'full_day'),coalesce(body.end_period,'full_day'),body.reason,body.employee_comment,body.document_url,body.document_name,coalesce(body.status,'draft'),0);
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_SAVE_DENIED'; END IF;RETURN p_id;
END $$;
CREATE FUNCTION public.p6one_hr_decide_absence(p_id uuid,p_expected_updated_at timestamptz,p_action text,p_comment text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item public.hr_absence_requests; affected integer;
BEGIN
 SELECT * INTO item FROM public.hr_absence_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT public.p6one_authorize(item.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_DECISION_DENIED'; END IF;
 IF item.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_ABSENCE_CONCURRENT_UPDATE'; END IF;
 IF p_action NOT IN('manager_approve','hr_approve','reject','cancel','archive','restore','reopen') THEN RAISE EXCEPTION 'RH_ABSENCE_ACTION_INVALID'; END IF;
 UPDATE public.hr_absence_requests SET status=CASE p_action WHEN 'manager_approve' THEN 'manager_approved' WHEN 'hr_approve' THEN 'approved' WHEN 'reject' THEN 'rejected' WHEN 'cancel' THEN 'cancelled' WHEN 'reopen' THEN 'draft' ELSE status END,manager_comment=CASE WHEN p_action='manager_approve' THEN p_comment ELSE manager_comment END,hr_comment=CASE WHEN p_action IN('hr_approve','reject') THEN p_comment ELSE hr_comment END,is_archived=CASE p_action WHEN 'archive' THEN true WHEN 'restore' THEN false ELSE is_archived END WHERE id=p_id;
 GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_DECISION_DENIED';END IF;RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb),public.p6one_hr_decide_absence(uuid,timestamptz,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb),public.p6one_hr_decide_absence(uuid,timestamptz,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
