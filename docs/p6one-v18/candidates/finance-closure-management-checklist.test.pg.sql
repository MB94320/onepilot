\set ON_ERROR_STOP on
-- Run only against an empty local PostgreSQL database. The stubs exercise the
-- exact names and requested actions of the DEMO authorization prerequisite.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_finance_period;
CREATE TABLE public.organizations (id uuid PRIMARY KEY);
INSERT INTO public.organizations VALUES ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.actor',true),'')::uuid
$$;
CREATE FUNCTION p6one_session_read.require_active(p_aal2 boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_aal2 AND current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN
   RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
END $$;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_tenant='00000000-0000-0000-0000-000000000001'::uuid AND auth.uid() IS NOT NULL
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='finance'
    AND (p_permission='READ' OR p_permission='WRITE' AND current_setting('fixture.readonly',true) IS DISTINCT FROM 'yes')
$$;
CREATE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_scope='finance.margins'
   AND p_action IN ('view','create','edit') AND current_setting('fixture.scope',true) IS DISTINCT FROM 'denied'
$$;

CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,p_scope text,p_object uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='documents' AND p_permission='READ'
  AND p_scope='document' AND p_object IS NOT NULL AND current_setting('fixture.ged',true)='visible'
$$;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY,public boolean);
CREATE TABLE storage.objects (bucket_id text,name text,PRIMARY KEY(bucket_id,name));
INSERT INTO storage.buckets VALUES ('finance-private',false);
CREATE TABLE public.platform_document_catalog (id uuid PRIMARY KEY,organization_id uuid,archived_at timestamptz);
CREATE TABLE public.document_versions (id uuid PRIMARY KEY,organization_id uuid,document_id uuid,status text,metadata jsonb);
INSERT INTO public.platform_document_catalog VALUES
 ('00000000-0000-0000-0000-000000000051','00000000-0000-0000-0000-000000000001',NULL),
 ('00000000-0000-0000-0000-000000000052','00000000-0000-0000-0000-000000000002',NULL);
INSERT INTO public.document_versions VALUES
 ('00000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000051','ACTIVE','{"privateFileReference":"storage://finance-private/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000051/00000000-0000-0000-0000-000000000061/qa.pdf"}'),
 ('00000000-0000-0000-0000-000000000062','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000052','ACTIVE','{"privateFileReference":"storage://finance-private/00000000-0000-0000-0000-000000000002/00000000-0000-0000-0000-000000000052/00000000-0000-0000-0000-000000000062/qa.pdf"}');
INSERT INTO storage.objects VALUES
 ('finance-private','00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000051/00000000-0000-0000-0000-000000000061/qa.pdf'),
 ('finance-private','00000000-0000-0000-0000-000000000002/00000000-0000-0000-0000-000000000052/00000000-0000-0000-0000-000000000062/qa.pdf');
INSERT INTO public.document_versions VALUES ('00000000-0000-0000-0000-000000000063','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000051','ACTIVE',
 '{"privateFileReference":"storage://finance-private/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000051/00000000-0000-0000-0000-000000000063/missing.pdf"}');
\ir finance-closure-review.sql
\ir finance-closure-management-checklist.sql
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),
 set_config('fixture.aal','aal2',false),set_config('fixture.ged','visible',false);
DO $proof$
DECLARE
 v_tenant uuid:='00000000-0000-0000-0000-000000000001';
 v_other uuid:='00000000-0000-0000-0000-000000000002';
 v_period date:='2026-03-01';
 v_document uuid:='00000000-0000-0000-0000-000000000051';
 v_version uuid:='00000000-0000-0000-0000-000000000061';
 v_control jsonb:=jsonb_build_object('key','pca','status','in_review','assignment','self','dueDate','2026-04-04',
  'comment','preuve comptable requise','action','rapprocher','proofChange','replace','documentId',v_document,'versionId',v_version);
 v_state jsonb;
BEGIN
 v_state:=public.p6one_finance_closure_review(v_tenant,'month',v_period,NULL::integer,NULL::jsonb);
 IF v_state->>'revision' IS NOT NULL OR v_state->>'canWrite' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Checklist should use the existing management review'; END IF;
 PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,'save',0,'in_review','self','2026-04-04','test gestion');
 v_state:=public.p6one_finance_closure_review(v_tenant,'month',v_period,1,v_control);
 IF v_state->>'revision' IS DISTINCT FROM '2' OR v_state#>>'{controls,0,proof,versionId}' IS DISTINCT FROM v_version::text
 OR v_state#>>'{controls,0,assignment}' IS DISTINCT FROM 'self' OR v_state#>>'{controls,0,dueDate}' IS DISTINCT FROM '2026-04-04'
 OR v_state#>>'{controls,0,comment}' IS DISTINCT FROM 'preuve comptable requise'
 OR v_state#>>'{controls,0,action}' IS DISTINCT FROM 'rapprocher' THEN
  RAISE EXCEPTION 'Checklist detail did not persist correctly'; END IF;
 PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,'save',2,'in_review','keep','2026-04-04','suivi modifié');
 v_state:=public.p6one_finance_closure_review(v_tenant,'month',v_period,NULL::integer,NULL::jsonb);
 IF v_state->>'revision' IS DISTINCT FROM '3' OR v_state#>>'{controls,0,proof,versionId}' IS DISTINCT FROM v_version::text THEN
  RAISE EXCEPTION 'Existing client update lost checklist'; END IF;
 IF public.p6one_finance_closure_review(v_tenant,'year',(v_period - interval '2 months')::date,NULL::integer,NULL::jsonb)->'controls' IS DISTINCT FROM '[]'::jsonb THEN
  RAISE EXCEPTION 'Year inherited month checklist'; END IF;
 PERFORM public.p6one_finance_closure_review(v_tenant,'year','2026-01-01','save',0,'in_review','self','2026-12-31','revue annuelle');
 IF public.p6one_finance_closure_review(v_tenant,'year','2026-01-01',1,v_control||'{"key":"reconciliations"}')#>>'{controls,0,key}' IS DISTINCT FROM 'reconciliations'
 OR public.p6one_finance_closure_review(v_tenant,'month',v_period,NULL::integer,NULL::jsonb)#>>'{controls,0,key}' IS DISTINCT FROM 'pca'
 THEN RAISE EXCEPTION 'Annual checklist did not persist independently'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,2,v_control);
  RAISE EXCEPTION 'Old revision succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_other,'month',v_period,NULL::integer,NULL::jsonb);
  RAISE EXCEPTION 'Foreign checklist leaked';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.ged','hidden',true);
 v_state:=public.p6one_finance_closure_review(v_tenant,'month',v_period,NULL::integer,NULL::jsonb);
 IF v_state#>>'{controls,0,proof,versionId}' IS NOT NULL
 OR v_state#>>'{controls,0,hasProof}' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'GED proof escaped its ACL'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,3,v_control||'{"proofChange":"remove"}');
  RAISE EXCEPTION 'Unavailable evidence was removed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,3,
  v_control||'{"proofChange":"keep","assignment":"keep","comment":"commentaire conservé"}');
 PERFORM set_config('fixture.ged','visible',true);
 v_state:=public.p6one_finance_closure_review(v_tenant,'month',v_period,NULL::integer,NULL::jsonb);
 IF v_state#>>'{controls,0,proof,versionId}' IS DISTINCT FROM v_version::text THEN
  RAISE EXCEPTION 'A checklist update erased an inaccessible proof'; END IF;
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,4,v_control||
   '{"documentId":"00000000-0000-0000-0000-000000000052","versionId":"00000000-0000-0000-0000-000000000062"}');
  RAISE EXCEPTION 'Cross-tenant evidence accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,4,v_control||'{"versionId":"00000000-0000-0000-0000-000000000063"}');
  RAISE EXCEPTION 'A version whose private file is absent was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,'save',4,'reviewed','keep','2026-04-04','revue terminée');
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,5,v_control);
  RAISE EXCEPTION 'Reviewed checklist edited outside management reopening';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_closure_review(v_tenant,'month',v_period,NULL::integer,NULL::jsonb);
  RAISE EXCEPTION 'AAL1 checklist leaked';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('anon','public.p6one_finance_closure_review(uuid,text,date,integer,jsonb)','EXECUTE') OR
    has_function_privilege('service_role','p6one_finance_closure.management_checklist(uuid,text,date,integer,jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'Excess checklist ACL'; END IF;
END
$proof$;
RESET ROLE;
\ir finance-closure-management-checklist-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_finance_closure_review(uuid,text,date,integer,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6one_finance_closure_review(uuid,text,date,text,integer,text,text,date,text)') IS NULL
 OR (SELECT count(*) FROM p6one_finance_closure.revisions WHERE checklist IS NOT NULL)<>5
 THEN RAISE EXCEPTION 'Rollback changed the previous closure management evidence'; END IF;
END
$rollback$;
SET ROLE authenticated;
SELECT public.p6one_finance_closure_review('00000000-0000-0000-0000-000000000001','month','2026-03-01','save',5,
 'in_review','keep','2026-04-04','réouverture après retour arrière');
RESET ROLE;
\ir finance-closure-management-checklist.sql
SET ROLE authenticated;
DO $reinstall$
DECLARE v_state jsonb;
BEGIN
 v_state:=public.p6one_finance_closure_review('00000000-0000-0000-0000-000000000001','month','2026-03-01',NULL::integer,NULL::jsonb);
 IF v_state->>'revision' IS DISTINCT FROM '6' OR v_state#>>'{controls,0,proof,versionId}'
 IS DISTINCT FROM '00000000-0000-0000-0000-000000000061' THEN RAISE EXCEPTION 'Reinstalled checklist lost the last persisted control'; END IF;
END
$reinstall$;
RESET ROLE;
\ir finance-closure-management-checklist-rollback.sql
SELECT 'FINANCE_MANAGEMENT_CHECKLIST_PERSISTENCE_GED_ROLLBACK_OK';
