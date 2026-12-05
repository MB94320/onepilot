BEGIN;
LOCK TABLE p6one_finance_expense.line_evidence IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS (SELECT FROM p6one_finance_expense.line_evidence)
 OR position('p6one_finance_expense.line_evidence_storage_verdict(' IN
    pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure))<>0
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_ROLLBACK_REQUIRES_CONFIDENTIALITY'; END IF;
END
$guard$;
DO $bridge$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_anchor text:=$anchor$jsonb_agg(jsonb_build_object('id',i.id,'date',i.expense_date$anchor$;
 v_previous text:=replace(v_source,v_anchor,$old$jsonb_agg(jsonb_build_object('date',i.expense_date$old$);
BEGIN
 IF length(v_source)-length(replace(v_source,v_anchor,''))<>length(v_anchor)
 OR md5(v_previous) IS DISTINCT FROM '03f4c82b769f366eb13f500260fc4b4e'
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_PROJECTION_CHANGED'; END IF;
 EXECUTE v_previous;
END
$bridge$;
DROP POLICY p6one_expense_ged_catalogue_scope ON public.platform_document_catalog;
DROP POLICY p6one_expense_ged_version_scope ON public.document_versions;
DROP POLICY p6one_expense_ged_catalogue_insert ON public.platform_document_catalog;
DROP POLICY p6one_expense_ged_catalogue_update ON public.platform_document_catalog;
DROP POLICY p6one_expense_ged_catalogue_delete ON public.platform_document_catalog;
DROP POLICY p6one_expense_ged_version_insert ON public.document_versions;
DROP POLICY p6one_expense_ged_version_update ON public.document_versions;
DROP POLICY p6one_expense_ged_version_delete ON public.document_versions;
DROP FUNCTION public.p6one_finance_expense_line_evidence(uuid,uuid,text,uuid,uuid,uuid,timestamptz);
DROP FUNCTION public.p6one_finance_expense_ged_row_allowed(uuid,uuid,uuid,boolean);
DROP FUNCTION p6one_finance_expense.line_evidence_storage_verdict(text,boolean);
DROP FUNCTION p6one_finance_expense.line_evidence_ged_allowed(uuid,uuid,uuid,text);
DROP FUNCTION p6one_finance_expense.line_evidence_actor(uuid,uuid);
DROP TABLE p6one_finance_expense.line_evidence;
COMMIT;
