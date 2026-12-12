-- Requires the isolated HR effectiveness fixture, with an implemented action and an authored response.
-- The local authority fixture models the canonical exact allow/deny and existing tenant authorization.
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,fr_label text NOT NULL,resource_bound boolean NOT NULL);
CREATE TABLE public.canonical_access_grants (
 organization_id uuid,user_id uuid,module_key text,permission_key text,
 scope_key text REFERENCES public.canonical_scope_registry(scope_key),scope_id uuid,effect text,
 starts_at timestamptz NOT NULL DEFAULT current_timestamp,ends_at timestamptz,revoked_at timestamptz
);
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_hr_authorize_base;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT 'tenant',uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fixture$
 SELECT public.fixture_hr_authorize_base($1,$2,$3,$4,$5)
 AND ($4 IS DISTINCT FROM 'quality.audit_hr' OR EXISTS (
   SELECT FROM public.canonical_access_grants g WHERE (g.organization_id,g.user_id,g.module_key,g.permission_key,g.scope_key)
    = ($1,auth.uid(),$2,$3,$4) AND (g.scope_id IS NULL OR g.scope_id=$5)
    AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
    AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
 ) AND NOT EXISTS (
   SELECT FROM public.canonical_access_grants g WHERE (g.organization_id,g.user_id,g.module_key,g.permission_key,g.scope_key)
    = ($1,auth.uid(),$2,$3,$4) AND (g.scope_id IS NULL OR g.scope_id=$5)
    AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
    AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
 ))
$fixture$;

GRANT USAGE ON SCHEMA auth TO authenticated;

\ir hr-audit-organization-exact-quality-review.sql

DO $empty$
BEGIN
 IF EXISTS(SELECT FROM public.canonical_access_grants)
 THEN RAISE EXCEPTION 'Installation created an authority grant'; END IF;
END
$empty$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
SELECT public.p6one_hr_audit_create('bbb00000-0000-0000-0000-000000000001','ccc00000-0000-0000-0000-000000000099',
 'Separate audit',CURRENT_DATE,NULL)->>'id';
RESET ROLE;

INSERT INTO public.canonical_access_grants (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect)
 VALUES ('bbb00000-0000-0000-0000-000000000001','aaa00000-0000-0000-0000-000000000002','quality','READ','quality.audit_hr',
 'ccc00000-0000-0000-0000-000000000001','allow');

SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}',false);
DO $reading$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000001';
 action_id uuid := 'eee00000-0000-0000-0000-000000000001';
BEGIN
 IF public.p6one_hr_audit_read(tenant,audit)->>'id' IS DISTINCT FROM audit::text
 OR public.p6one_hr_audit_responses_read(tenant,audit)->>'canWrite' IS DISTINCT FROM 'false'
 OR public.p6one_hr_audit_actions_read(tenant,audit)->>'canCreate' IS DISTINCT FROM 'false'
 OR public.p6one_hr_audit_review_scope(tenant,audit)->>'canReview' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'Exact read-only capability is incorrect'; END IF;
 BEGIN
  PERFORM public.p6one_hr_audit_read(tenant,'ccc00000-0000-0000-0000-000000000099');
  RAISE EXCEPTION 'Neighbor audit was visible';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_read('bbb00000-0000-0000-0000-000000000002',audit);
  RAISE EXCEPTION 'Cross tenant was visible';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_list(tenant,'',0);
  RAISE EXCEPTION 'General audit register unexpectedly available';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id);
  RAISE EXCEPTION 'A reader accessed the decision command';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT FROM public.project_audits WHERE id=audit)
 OR EXISTS(SELECT FROM public.project_actions WHERE id=action_id)
 OR public.p6one_authorize(tenant,'resources','READ','reporting',tenant)
 THEN RAISE EXCEPTION 'Exact scope expanded base RH or QMS visibility'; END IF;
END
$reading$;
RESET ROLE;

INSERT INTO public.canonical_access_grants (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect)
 VALUES ('bbb00000-0000-0000-0000-000000000001','aaa00000-0000-0000-0000-000000000002','quality','APPROVE','quality.audit_hr',
 'ccc00000-0000-0000-0000-000000000001','allow');

SET ROLE authenticated;
DO $aal$
BEGIN
 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}',true);
 BEGIN
  PERFORM public.p6one_hr_audit_read('bbb00000-0000-0000-0000-000000000001','ccc00000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'AAL1 used an exact audit grant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$aal$;
RESET ROLE;

-- Even a trusted writer entering the source trigger cannot modify a result while approving.
DO $source_boundary$
BEGIN
 BEGIN
  UPDATE public.project_actions SET actual_result='Unapproved result edit',status='closed',
   effectiveness_status='effective',effectiveness_review_date=CURRENT_DATE
  WHERE id='eee00000-0000-0000-0000-000000000001';
  RAISE EXCEPTION 'Exact approval permitted editing the implementation';
 EXCEPTION WHEN insufficient_privilege THEN
  IF sqlerrm<>'QUALITY_ACTION_SOURCE_SCOPE_DENIED' THEN RAISE; END IF;
 END;
END
$source_boundary$;

SET ROLE authenticated;
DO $approve$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000001';
 action_id uuid := 'eee00000-0000-0000-0000-000000000001';
 question uuid;
 scope jsonb;
 decision jsonb;
 revision timestamptz;
 response_revision integer;
BEGIN
 scope:=public.p6one_hr_audit_review_scope(tenant,audit);
 IF scope->>'canReview' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Exact review unavailable'; END IF;
 BEGIN
  PERFORM public.p6one_hr_audit_create(tenant,'ccc00000-0000-0000-0000-000000000098','Forbidden creation',CURRENT_DATE,NULL);
  RAISE EXCEPTION 'Reviewer created audit';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_responses_save(tenant,audit,'[]'::jsonb);
  RAISE EXCEPTION 'Reviewer edited underlying answers';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_owner_choices(tenant,audit,action_id,'SY');
  RAISE EXCEPTION 'Reviewer reached the HR assignable people directory';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_record_implementation(tenant,audit,action_id,now(),CURRENT_DATE,'Edit','Fixture proof');
  RAISE EXCEPTION 'Reviewer recorded implementation';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 revision:=(public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id)->>'updatedAt')::timestamptz;
 decision:=public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id,revision,CURRENT_DATE,'effective','Independent QA');
 IF decision->>'status' IS DISTINCT FROM 'closed' OR decision->>'proof' IS DISTINCT FROM 'GED-A02' THEN
  RAISE EXCEPTION 'Independent effect decision failed'; END IF;

 SELECT (value->>'questionId')::uuid INTO question FROM jsonb_array_elements(scope->'questions')
 WHERE value->>'reason' IS NULL ORDER BY value->>'questionId' LIMIT 1;
 IF question IS NULL THEN RAISE EXCEPTION 'No eligible recorded response in the fixture'; END IF;
 SELECT (value->>'revision')::integer INTO STRICT response_revision FROM jsonb_array_elements(scope->'questions')
 WHERE value->>'questionId'=question::text;
 PERFORM public.p6one_hr_audit_review_response(tenant,audit,question,response_revision);
END
$approve$;
RESET ROLE;

DO $stored$
BEGIN
 IF NOT EXISTS (SELECT FROM public.project_actions
  WHERE id='eee00000-0000-0000-0000-000000000001' AND closure_validated AND status='closed'
  AND closure_validated_by='aaa00000-0000-0000-0000-000000000002' AND actual_result='Résultat synthétique')
 OR NOT EXISTS (SELECT FROM public.project_audit_responses
  WHERE audit_id='ccc00000-0000-0000-0000-000000000001' AND workflow_status='validated'
  AND auditor_user_id='aaa00000-0000-0000-0000-000000000001' AND validated_by='aaa00000-0000-0000-0000-000000000002')
 THEN RAISE EXCEPTION 'Independent decision, original author or audited implementation was lost'; END IF;
END
$stored$;

INSERT INTO public.canonical_access_grants (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect)
 VALUES ('bbb00000-0000-0000-0000-000000000001','aaa00000-0000-0000-0000-000000000002','quality','READ','quality.audit_hr',
 'ccc00000-0000-0000-0000-000000000001','deny');
SET ROLE authenticated;
DO $revocation$
BEGIN
 BEGIN
  PERFORM public.p6one_hr_audit_read('bbb00000-0000-0000-0000-000000000001','ccc00000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'Explicit deny did not override the exact allow';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$revocation$;
RESET ROLE;

\ir hr-audit-organization-exact-quality-review-rollback.sql

DO $rollback$
BEGIN
 IF to_regprocedure('p6one_delivery.hr_audit_exact_quality_allowed(uuid,uuid,boolean)') IS NOT NULL
 OR (SELECT count(*) FROM public.canonical_access_grants WHERE scope_key='quality.audit_hr')<>3
 OR NOT EXISTS (SELECT FROM public.project_actions WHERE id='eee00000-0000-0000-0000-000000000001' AND status='closed')
 THEN RAISE EXCEPTION 'Rollback did not preserve grants and verified decision'; END IF;
END
$rollback$;
