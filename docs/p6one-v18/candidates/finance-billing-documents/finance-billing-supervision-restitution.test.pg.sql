\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL database.
\ir finance-billing-supervision-register.test.pg.sql
\ir finance-billing-supervision-register.sql
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';
CREATE TABLE public.platform_access_grants (
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,
 suspended_at timestamptz,archived_at timestamptz,starts_at timestamptz,ends_at timestamptz,
 submodule_keys text[],action_keys text[],can_export boolean
);
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
-- The existing authored function is a compatibility prerequisite, tested independently.
CREATE FUNCTION public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb)
RETURNS boolean LANGUAGE sql AS 'SELECT false';
\ir ../finance-ordinary-restitution-veto.sql
\ir finance-billing-supervision-restitution.sql
DO $qualification$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_other uuid:='10000000-0000-0000-0000-000000000002';
 v_project uuid:='10000000-0000-0000-0000-000000000071';
 v_actor uuid:=auth.uid();
 v_doc uuid:='10000000-0000-0000-0000-000000000091';
 v_ungranted uuid:='10000000-0000-0000-0000-000000000094';
 v_expected jsonb:=jsonb_build_array(jsonb_build_object('id',v_doc,'version',1));
BEGIN
 DELETE FROM public.canonical_access_grants WHERE organization_id=v_tenant AND permission_key='READ' AND effect='deny';
 SET LOCAL ROLE authenticated;
 IF public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,v_expected,'supervision') IS NOT TRUE THEN
  RAISE EXCEPTION 'Readable cross-author supervision row should permit bounded restitution';
 END IF;
 IF public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,v_expected) IS NOT FALSE THEN
  RAISE EXCEPTION 'Authored function changed';
 END IF;
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(v_other,'bl',NULL,v_expected,'supervision');
  RAISE EXCEPTION 'Cross-tenant restitution accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,
    jsonb_build_array(jsonb_build_object('id',v_doc,'version',2)),'supervision');
  RAISE EXCEPTION 'Stale version accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,
    jsonb_build_array(jsonb_build_object('id',v_ungranted,'version',1)),'supervision');
  RAISE EXCEPTION 'Unlisted document accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,v_expected,'authored');
  RAISE EXCEPTION 'Invalid read mode accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,v_expected,'supervision');
  RAISE EXCEPTION 'AAL1 restitution accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 RESET ROLE;
 INSERT INTO public.canonical_access_grants
 VALUES(v_tenant,v_actor,'finance','EXPORT','project',v_project,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
 SET LOCAL ROLE authenticated;
 IF public.p6one_billing_document_ordinary_restitution(v_tenant,'bl',NULL,v_expected,'supervision') IS NOT FALSE THEN
  RAISE EXCEPTION 'An explicit EXPORT veto on a non-projected line project should refuse restitution';
 END IF;
 IF has_function_privilege('anon','public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb,text)','EXECUTE')
    OR has_function_privilege('service_role','p6one_billing_drafts.check_supervision_restitution(uuid,text,uuid,jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'Excess restitution ACL';
 END IF;
 RESET ROLE;
END
$qualification$;
\ir finance-billing-supervision-restitution-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb,text)') IS NOT NULL
 OR to_regprocedure('public.p6one_billing_document_ordinary_restitution(uuid,text,uuid,jsonb)') IS NULL
 OR to_regprocedure('public.p6one_billing_document_supervision_register(uuid,text,uuid,integer)') IS NULL
 OR (SELECT count(*) FROM p6one_billing_drafts.issued_snapshots)<>4 THEN
  RAISE EXCEPTION 'Rollback altered the existing registers or snapshot data';
 END IF;
END
$rollback$;
SELECT 'COPIL_RESTITUTION_SCOPED_VETO_ROLLBACK_OK';
