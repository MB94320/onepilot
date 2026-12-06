-- Management checklist stored in the same append-only monthly/annual revision stream.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regclass('p6one_finance_closure.revisions') IS NULL
 OR to_regprocedure('p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text)') IS NULL
 OR to_regclass('public.platform_document_catalog') IS NULL OR to_regclass('public.document_versions') IS NULL
 OR to_regclass('storage.objects') IS NULL OR to_regclass('storage.buckets') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_PREREQUISITES'; END IF;
END
$preflight$;

ALTER TABLE p6one_finance_closure.revisions ADD COLUMN IF NOT EXISTS checklist jsonb;
-- The existing editor and older clients continue the latest checklist when
-- creating a new management revision.
CREATE FUNCTION p6one_finance_closure.carry_checklist()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
BEGIN
 IF NEW.checklist IS NULL THEN
  SELECT r.checklist INTO NEW.checklist FROM p6one_finance_closure.revisions r
  WHERE r.organization_id=NEW.organization_id AND r.period_kind=NEW.period_kind AND r.period_start=NEW.period_start
    AND r.revision<NEW.revision AND r.checklist IS NOT NULL ORDER BY r.revision DESC LIMIT 1;
 END IF;
 RETURN NEW;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.carry_checklist() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER carry_management_checklist BEFORE INSERT ON p6one_finance_closure.revisions
 FOR EACH ROW EXECUTE FUNCTION p6one_finance_closure.carry_checklist();

CREATE FUNCTION p6one_finance_closure.checklist_evidence_visible(p_tenant uuid,p_document uuid,p_version uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT p_document IS NOT NULL AND p_version IS NOT NULL
 AND public.p6one_authorize(p_tenant,'documents','READ','document',p_document) IS TRUE
 AND public.p6one_authorize(p_tenant,'documents','READ','document',p_version) IS TRUE
 AND EXISTS (
  SELECT FROM public.platform_document_catalog d JOIN public.document_versions v
   ON (v.organization_id,v.document_id)=(d.organization_id,d.id)
  WHERE d.organization_id=p_tenant AND d.id=p_document AND d.archived_at IS NULL
   AND v.id=p_version AND v.status='ACTIVE'
   AND v.metadata->>'privateFileReference' ~ ('^storage://[a-z0-9][a-z0-9-]{0,62}/'||p_tenant||'/'||p_document||'/'||p_version||'/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$')
   AND EXISTS(SELECT FROM storage.buckets bucket JOIN storage.objects object ON object.bucket_id=bucket.id
    WHERE bucket.id=split_part(v.metadata->>'privateFileReference','/',3) AND bucket.public IS FALSE
     AND object.name=substr(v.metadata->>'privateFileReference',length('storage://'||bucket.id||'/')+1))
 )
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.management_checklist(
 p_tenant uuid,p_kind text,p_period date,p_expected_revision integer,p_control jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_state jsonb;
 v_current p6one_finance_closure.revisions%ROWTYPE;
 v_can_edit boolean;
 v_key text;
 v_status text;
 v_assignment text;
 v_due_date date;
 v_comment text;
 v_action text;
 v_proof_change text;
 v_responsible uuid;
 v_proof jsonb;
 v_saved jsonb;
 v_entry jsonb;
 v_visible jsonb;
BEGIN
 v_state:=p6one_finance_closure.review(p_tenant,p_kind,p_period,'get',NULL,NULL,NULL,NULL,NULL);
 IF p_control IS NOT NULL THEN
  -- Same stream and lock as the management review save.
  PERFORM pg_advisory_xact_lock(hashtextextended(concat('finance-closure-review:',p_tenant,':',p_kind,':',p_period),0));
  v_state:=p6one_finance_closure.review(p_tenant,p_kind,p_period,'get',NULL,NULL,NULL,NULL,NULL);
 END IF;
 SELECT * INTO v_current FROM p6one_finance_closure.revisions r
 WHERE r.organization_id=p_tenant AND r.period_kind=p_kind AND r.period_start=p_period ORDER BY r.revision DESC LIMIT 1;
 IF v_current.revision IS NOT NULL AND v_current.checklist IS NULL THEN
  SELECT r.checklist INTO v_current.checklist FROM p6one_finance_closure.revisions r
  WHERE r.organization_id=p_tenant AND r.period_kind=p_kind AND r.period_start=p_period
  AND r.checklist IS NOT NULL ORDER BY r.revision DESC LIMIT 1;
 END IF;
 v_can_edit:=v_current.revision IS NOT NULL AND v_current.status<>'reviewed' AND (v_state->>'canWrite')::boolean IS TRUE;

 IF p_control IS NOT NULL THEN
  IF NOT v_can_edit THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_DENIED' USING ERRCODE='42501'; END IF;
  IF p_expected_revision IS DISTINCT FROM v_current.revision THEN
   RAISE EXCEPTION 'FINANCE_CLOSURE_REVIEW_CONFLICT' USING ERRCODE='PT409';
  END IF;
  IF jsonb_typeof(p_control) IS DISTINCT FROM 'object' OR octet_length(p_control::text)>8192
   OR EXISTS(SELECT FROM jsonb_object_keys(p_control) AS keys(name)
    WHERE keys.name NOT IN ('key','status','assignment','dueDate','comment','action','proofChange','documentId','versionId'))
   OR jsonb_typeof(p_control->'comment') IS DISTINCT FROM 'string'
   OR jsonb_typeof(p_control->'action') IS DISTINCT FROM 'string'
  THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_INVALID' USING ERRCODE='22023'; END IF;

  v_key:=p_control->>'key'; v_status:=p_control->>'status'; v_assignment:=p_control->>'assignment';
  v_comment:=btrim(p_control->>'comment'); v_action:=btrim(p_control->>'action'); v_proof_change:=p_control->>'proofChange';
  IF v_key IS NULL OR v_key NOT IN ('pca','fae','fnp','cca','reconciliations','adjustments','reversals')
   OR v_status IS NULL OR v_status NOT IN ('planned','in_review','reviewed')
   OR v_assignment IS NULL OR v_assignment NOT IN ('keep','self','release')
   OR v_proof_change IS NULL OR v_proof_change NOT IN ('keep','replace','remove')
   OR char_length(v_comment)>1000 OR char_length(v_action)>300
   OR p_control->>'dueDate' IS NOT NULL AND (
    p_control->>'dueDate' !~ '^(19|20|21)[0-9]{2}-[0-9]{2}-[0-9]{2}$' OR
    NOT pg_input_is_valid(p_control->>'dueDate','date'))
  THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_INVALID' USING ERRCODE='22023'; END IF;
  v_due_date:=(p_control->>'dueDate')::date;
  v_entry:=v_current.checklist->v_key;
  v_responsible:=(v_entry->>'responsibleId')::uuid;
  IF v_assignment='self' AND v_responsible IS NOT NULL AND v_responsible<>v_actor THEN
   RAISE EXCEPTION 'FINANCE_CLOSURE_ALREADY_ASSIGNED' USING ERRCODE='PT409';
  END IF;
  IF v_assignment='release' AND v_responsible IS DISTINCT FROM v_actor THEN
   RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_DENIED' USING ERRCODE='42501';
  END IF;
  v_responsible:=CASE v_assignment WHEN 'self' THEN v_actor WHEN 'keep' THEN v_responsible ELSE NULL END;
  IF v_status<>'planned' AND (v_responsible IS NULL OR v_due_date IS NULL) THEN
   RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_INVALID' USING ERRCODE='22023';
  END IF;

  v_proof:=v_entry->'proof';
  IF v_proof_change<>'keep' AND v_proof IS NOT NULL AND
    NOT p6one_finance_closure.checklist_evidence_visible(p_tenant,(v_proof->>'documentId')::uuid,(v_proof->>'versionId')::uuid)
  THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF v_proof_change='replace' THEN
   IF NOT coalesce(pg_input_is_valid(p_control->>'documentId','uuid'),false)
    OR NOT coalesce(pg_input_is_valid(p_control->>'versionId','uuid'),false)
   THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_INVALID' USING ERRCODE='22023'; END IF;
   IF NOT p6one_finance_closure.checklist_evidence_visible(p_tenant,(p_control->>'documentId')::uuid,(p_control->>'versionId')::uuid)
   THEN RAISE EXCEPTION 'FINANCE_CLOSURE_CHECKLIST_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
   v_proof:=jsonb_build_object('documentId',(p_control->>'documentId')::uuid,'versionId',(p_control->>'versionId')::uuid);
  ELSIF v_proof_change='remove' THEN
   v_proof:=NULL;
  END IF;
  v_saved:=jsonb_strip_nulls(jsonb_build_object('status',v_status,'responsibleId',v_responsible,
   'dueDate',v_due_date,'comment',v_comment,'action',v_action,'proof',v_proof));
  IF v_entry IS DISTINCT FROM v_saved THEN
   INSERT INTO p6one_finance_closure.revisions(organization_id,period_kind,period_start,revision,status,responsible_id,due_date,memo,created_by,checklist)
   VALUES(p_tenant,p_kind,p_period,v_current.revision+1,v_current.status,v_current.responsible_id,v_current.due_date,
    v_current.memo,v_actor,jsonb_set(coalesce(v_current.checklist,'{}'::jsonb),ARRAY[v_key],v_saved,true))
   RETURNING * INTO v_current;
  END IF;
 END IF;

 SELECT coalesce(jsonb_agg( jsonb_build_object('key',control.key,'status',control.value->>'status',
  'assignment',CASE WHEN control.value->>'responsibleId' IS NULL THEN 'none'
   WHEN control.value->>'responsibleId'=v_actor::text THEN 'self' ELSE 'other' END,
  'dueDate',control.value->>'dueDate','comment',control.value->>'comment','action',control.value->>'action',
  'proof',CASE WHEN p6one_finance_closure.checklist_evidence_visible(p_tenant,
   (control.value#>>'{proof,documentId}')::uuid,(control.value#>>'{proof,versionId}')::uuid)
   THEN control.value->'proof' ELSE NULL END,'hasProof',control.value ? 'proof') ORDER BY control.key),'[]'::jsonb)
 INTO v_visible FROM jsonb_each(coalesce(v_current.checklist,'{}'::jsonb)) control;
 RETURN jsonb_build_object('revision',v_current.revision,'canWrite',v_can_edit,'controls',v_visible);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.management_checklist(uuid,text,date,integer,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.management_checklist(uuid,text,date,integer,jsonb) TO authenticated;

CREATE FUNCTION public.p6one_finance_closure_review(
 p_tenant uuid,p_kind text,p_period date,p_expected_revision integer,p_control jsonb
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_closure.management_checklist(p_tenant,p_kind,p_period,p_expected_revision,p_control)
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_closure_review(uuid,text,date,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_closure_review(uuid,text,date,integer,jsonb) TO authenticated;
COMMIT;
