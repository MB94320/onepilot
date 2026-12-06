-- Use an independently reviewed, exact operating source for its author draft only.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION p6one_finance_closure.operating_author_reference_allowed(
 p_tenant uuid,p_month date,p_currency text,p_document uuid,p_version uuid
) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $body$
DECLARE v_actor uuid:=auth.uid(); s p6one_finance_closure.source_evidence%ROWTYPE; v_etag text;
 v_document_decision jsonb; v_version_decision jsonb;
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR p6one_finance_closure.operating_author_allowed(p_tenant,'READ') IS NOT TRUE
 OR p6one_finance_closure.operating_author_allowed(p_tenant,'WRITE') IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RETURN false; END IF;
 SELECT e.* INTO s FROM p6one_finance_closure.source_evidence e
 JOIN public.platform_document_catalog d ON (d.organization_id,d.id)=(e.organization_id,e.document_id)
 JOIN public.document_versions v ON (v.organization_id,v.document_id,v.id)=(e.organization_id,e.document_id,e.version_id)
 WHERE (e.organization_id,e.closing_month,e.currency,e.document_id,e.version_id)
     =(p_tenant,p_month,p_currency,p_document,p_version)
  AND e.category='operating_statement' AND e.source_date=p_month AND e.project_id IS NULL AND e.supplier_id IS NULL
  AND e.uploader=v_actor AND e.approval IS TRUE AND e.reviewed_at IS NOT NULL AND e.reviewer<>v_actor
  AND e.path=concat(p_tenant,'/',p_document,'/',p_version,'/finance-source-evidence.pdf')
  AND d.module_key='finance' AND d.phase='closure' AND d.category=e.category AND d.status='approved'
  AND d.archived_at IS NULL AND d.file_format='PDF' AND d.source_reference=e.source_reference
  AND v.status='ACTIVE' AND v.classification='INTERNAL'
  AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||e.path
  AND v.metadata#>>'{operatingStatement,month}'=p_month::text
  AND v.metadata#>>'{operatingStatement,currency}'=p_currency;
 IF NOT FOUND OR p6one_demo_ged.managed_version_veto(p_tenant,p_version,v_actor) IS NOT FALSE THEN RETURN false; END IF;
 v_document_decision:=public.p6one_authorization_decision(p_tenant,'documents','READ','document',p_document);
 v_version_decision:=public.p6one_authorization_decision(p_tenant,'documents','READ','document',p_version);
 IF (v_document_decision->>'allowed' IS DISTINCT FROM 'true' AND v_document_decision->>'source' IS DISTINCT FROM 'scope')
 OR (v_version_decision->>'allowed' IS DISTINCT FROM 'true' AND v_version_decision->>'source' IS DISTINCT FROM 'scope')
 THEN RETURN false; END IF;
 v_etag:=p6one_finance_closure.source_evidence_etag(s.path,s.uploader);
 RETURN v_etag IS NOT NULL AND (SELECT count(*)=1 FROM public.canonical_audit_events a
  WHERE a.organization_id=p_tenant AND a.actor_user_id=s.reviewer AND a.target_type='document' AND a.target_id=p_document
    AND a.action_key='finance.source_evidence.approve' AND a.result='success'
    AND a.metadata->>'category'=s.category AND a.metadata->>'period'=p_month::text
    AND a.metadata->>'sourceDate'=s.source_date::text AND a.metadata->>'versionId'=p_version::text
    AND a.metadata->>'commandId'=s.command_id::text AND a.metadata->>'etag'=v_etag
    AND a.metadata->'projectId'='null'::jsonb AND a.metadata->'supplierId'='null'::jsonb);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_author_reference_allowed(uuid,date,text,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.operating_own_draft_visible(p_row p6one_finance_closure.operating_statements)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $body$
DECLARE v_journal jsonb;
BEGIN
 IF p_row.prepared_by IS DISTINCT FROM auth.uid() OR p_row.attested_at IS NOT NULL
 OR public.p6_money_reporting_context(p_row.organization_id,'finance','tenant',NULL,
    (p_row.month+interval '1 month')::date-1)->>'reporting_currency' IS DISTINCT FROM p_row.currency
 OR p6one_finance_closure.operating_author_reference_allowed(
   p_row.organization_id,p_row.month,p_row.currency,p_row.document_id,p_row.version_id) IS NOT TRUE
 THEN RETURN false; END IF;
 v_journal:=p6one_finance_closure.operating_journal(p_row.organization_id,p_row.month,p_row.currency);
 RETURN v_journal IS NOT NULL AND (v_journal->>'revision')::integer=p_row.journal_revision
  AND v_journal->'amounts'=p_row.journal_amounts;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_own_draft_visible(p6one_finance_closure.operating_statements)
 FROM PUBLIC,anon,authenticated,service_role;
DO $delta$
DECLARE
 v_target regprocedure:=to_regprocedure('public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb)');
 v_source text:=replace(pg_get_functiondef(v_target),chr(13),'');
 v_proof_before text:=$a$  IF NOT p6one_finance_closure.operating_statement_document(p_tenant,p_month,v_currency,v_document,v_version)$a$;
 v_proof_after text:=$a$  IF p6one_finance_closure.operating_statement_document(p_tenant,p_month,v_currency,v_document,v_version) IS NOT TRUE
   AND p6one_finance_closure.operating_author_reference_allowed(p_tenant,p_month,v_currency,v_document,v_version) IS NOT TRUE$a$;
 v_draft_before text:=$a$  AND p6one_finance_closure.operating_statement_visible(v_latest)
 THEN v_draft:=$a$;
 v_draft_after text:=$a$  AND (p6one_finance_closure.operating_statement_visible(v_latest)
   OR (v_can_prepare AND p6one_finance_closure.operating_own_draft_visible(v_latest)))
 THEN v_draft:=$a$;
 v_changed text;
BEGIN
 IF v_source IS NULL
 OR length(v_source)-length(replace(v_source,v_proof_before,''))<>length(v_proof_before)
 OR length(v_source)-length(replace(v_source,v_draft_before,''))<>length(v_draft_before)
 THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHOR_PROOF_ANCHORS'; END IF;
 v_changed:=replace(replace(v_source,v_proof_before,v_proof_after),v_draft_before,v_draft_after);
 IF md5(v_source) IS DISTINCT FROM 'c2ba1104b19579b88927616ad69f8ab3'
 OR md5(replace(pg_get_functiondef(to_regprocedure('p6one_finance_closure.operating_statement_visible(p6one_finance_closure.operating_statements)')),chr(13),'')) IS DISTINCT FROM '620c1da27fa6d0bb8ddc8396f3abbb44'
 OR md5(replace(pg_get_functiondef(to_regprocedure('p6one_finance_closure.operating_statement_document(uuid,date,text,uuid,uuid)')),chr(13),'')) IS DISTINCT FROM 'b4f0b66109c6742f9aff5b790820a774'
 THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHOR_PROOF_PREDECESSOR'; END IF;
 EXECUTE v_changed;
END
$delta$;
COMMIT;
