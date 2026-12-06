-- Permit an authorized F12 author to reference their exact independently reviewed source.
-- The reference does not authorize reading the PDF, and it cannot be used to attest or post.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $check$
BEGIN
 IF md5(replace(pg_get_functiondef(to_regprocedure('p6one_finance_closure.purchase_amount(uuid,date,text,text,uuid,uuid,text,uuid,uuid,jsonb)')),chr(13),''))
      IS DISTINCT FROM '09ade4dc4afd8581a136a2e2cff5e9db'
 OR md5(replace(pg_get_functiondef(to_regprocedure('p6one_finance_closure.purchase_line_visible(p6one_finance_closure.purchase_lines,text)')),chr(13),''))
      IS DISTINCT FROM '2a285ebb67a95671938681a3be385ac7'
 OR md5(replace(pg_get_functiondef(to_regprocedure('public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)')),chr(13),''))
      IS DISTINCT FROM '24c59c109b950c0a2640ffd40d60d44c'
 OR md5(replace(pg_get_functiondef(to_regprocedure('p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)')),chr(13),''))
      IS DISTINCT FROM '664b058955514f43e4929938a6b7c34a'
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_AUTHOR_PREDECESSOR'; END IF;
END
$check$;

CREATE FUNCTION p6one_finance_closure.purchase_author_reference_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_author_reference_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_author_reference_allowed(
 p_tenant uuid,p_month date,p_document uuid,p_version uuid,p_category text,p_project uuid,p_supplier uuid,p_reference text,p_currency text
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_actor uuid:=auth.uid(); s p6one_finance_closure.source_evidence%ROWTYPE; v_etag text;
 v_document_decision jsonb; v_version_decision jsonb;
BEGIN
 IF NOT p6one_finance_closure.purchase_author_reference_enabled() OR v_actor IS NULL
 OR p_tenant IS NULL OR p_category IS NULL OR p_category NOT IN ('purchase_extract','purchase_receipt','supplier_invoice','supplier_credit')
 OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR public.is_organization_member(p_tenant) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance','WRITE') IS NOT TRUE
 OR p6one_finance_closure.source_margins_allowed(p_tenant,'WRITE') IS NOT TRUE
 OR p6one_finance_closure.purchase_project_access(p_tenant,p_project,p_supplier,'WRITE') IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RETURN false; END IF;
 PERFORM p6one_session_read.require_active(true);

 SELECT e.* INTO s FROM p6one_finance_closure.source_evidence e
 JOIN public.platform_document_catalog d ON (d.organization_id,d.id)=(e.organization_id,e.document_id)
 JOIN public.document_versions v ON (v.organization_id,v.document_id,v.id)=(e.organization_id,e.document_id,e.version_id)
 WHERE (e.organization_id,e.closing_month,e.document_id,e.version_id,e.category,e.project_id,e.supplier_id,e.source_reference,e.currency)
   =(p_tenant,p_month,p_document,p_version,p_category,p_project,p_supplier,p_reference,p_currency)
  AND e.uploader=v_actor AND e.approval IS TRUE AND e.reviewed_at IS NOT NULL AND e.reviewer<>v_actor
  AND e.path=concat(p_tenant,'/',p_document,'/',p_version,'/finance-source-evidence.pdf')
  AND d.module_key='finance' AND d.category=p_category AND d.status='approved' AND d.archived_at IS NULL
  AND v.status='ACTIVE' AND v.classification='INTERNAL'
  AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||e.path
  AND v.metadata#>>'{purchaseCutoff,projectId}'=p_project::text
  AND v.metadata#>>'{purchaseCutoff,supplierId}'=p_supplier::text
  AND v.metadata#>>'{purchaseCutoff,reference}'=p_reference
  AND v.metadata#>>'{purchaseCutoff,currency}'=p_currency
  AND v.metadata#>>'{purchaseCutoff,closingMonth}'=p_month::text
  AND v.metadata#>>'{purchaseCutoff,date}'=e.source_date::text;
 IF NOT FOUND OR p6one_demo_ged.managed_version_veto(p_tenant,p_version,v_actor) IS NOT FALSE THEN RETURN false; END IF;
 v_document_decision:=public.p6one_authorization_decision(p_tenant,'documents','READ','document',p_document);
 v_version_decision:=public.p6one_authorization_decision(p_tenant,'documents','READ','document',p_version);
 -- Only absence of an object grant may be replaced by exact authorship. A negative decision remains authoritative.
 IF (v_document_decision->>'allowed' IS DISTINCT FROM 'true' AND v_document_decision->>'source' IS DISTINCT FROM 'scope')
 OR (v_version_decision->>'allowed' IS DISTINCT FROM 'true' AND v_version_decision->>'source' IS DISTINCT FROM 'scope')
 THEN RETURN false; END IF;
 v_etag:=p6one_finance_closure.source_evidence_etag(s.path,v_actor);
 RETURN v_etag IS NOT NULL AND (SELECT count(*)=1 FROM public.canonical_audit_events a
  WHERE a.organization_id=p_tenant AND a.actor_user_id=s.reviewer AND a.target_type='document' AND a.target_id=p_document
    AND a.action_key='finance.source_evidence.approve' AND a.result='success'
    AND a.metadata->>'category'=p_category AND a.metadata->>'period'=p_month::text
    AND a.metadata->>'sourceDate'=s.source_date::text AND a.metadata->>'versionId'=p_version::text
    AND a.metadata->>'commandId'=s.command_id::text AND a.metadata->>'projectId'=p_project::text
    AND a.metadata->>'supplierId'=p_supplier::text AND a.metadata->>'etag'=v_etag);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_author_reference_allowed(uuid,date,uuid,uuid,text,uuid,uuid,text,text)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_proof_in_context(
 p_tenant uuid,p_month date,p_author boolean,p_document uuid,p_version uuid,p_category text,
 p_project uuid,p_supplier uuid,p_reference text,p_currency text
) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_closure.purchase_proof(p_tenant,p_document,p_version,p_category,p_project,p_supplier,p_reference,p_currency)
 OR (p_author IS TRUE AND p6one_finance_closure.purchase_author_reference_allowed(
  p_tenant,p_month,p_document,p_version,p_category,p_project,p_supplier,p_reference,p_currency))
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_proof_in_context(uuid,date,boolean,uuid,uuid,text,uuid,uuid,text,text)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_author_references(p_tenant uuid,p_month date)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.date,row.reference),'[]'::jsonb) FROM (
  SELECT e.document_id AS "documentId",e.version_id AS "versionId",e.source_reference AS reference,
   e.source_date AS date,e.category,e.currency,e.project_id AS "projectId",e.supplier_id AS "supplierId"
  FROM p6one_finance_closure.source_evidence e
  WHERE e.organization_id=p_tenant AND e.closing_month=p_month AND e.uploader=auth.uid() AND e.approval IS TRUE
   AND p6one_finance_closure.purchase_author_reference_allowed(e.organization_id,e.closing_month,e.document_id,e.version_id,
       e.category,e.project_id,e.supplier_id,e.source_reference,e.currency)
  ORDER BY e.source_date,e.source_reference,e.version_id LIMIT 40
 ) row
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_author_references(uuid,date) FROM PUBLIC,anon,authenticated,service_role;

-- Move the exact calculation to a private implementation, shared by authors and existing consumers.
DO $calculation$
DECLARE f text:=replace(pg_get_functiondef('p6one_finance_closure.purchase_amount(uuid,date,text,text,uuid,uuid,text,uuid,uuid,jsonb)'::regprocedure),chr(13),'');
 v_proof text:='p6one_finance_closure.purchase_proof(p_tenant,';
BEGIN
 IF strpos(f,'p_payload jsonb)')=0 OR length(f)-length(replace(f,v_proof,''))<>2*length(v_proof)
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_AUTHOR_CALCULATION_ANCHORS'; END IF;
 EXECUTE replace(replace(replace(f,
   'p6one_finance_closure.purchase_amount(','p6one_finance_closure.purchase_amount_in_context('),
   'p_payload jsonb)','p_payload jsonb, p_author boolean)'),
   v_proof,'p6one_finance_closure.purchase_proof_in_context(p_tenant,p_month,p_author,');
END
$calculation$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_amount_in_context(uuid,date,text,text,uuid,uuid,text,uuid,uuid,jsonb,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION p6one_finance_closure.purchase_amount(
 p_tenant uuid,p_month date,p_kind text,p_currency text,p_project uuid,p_supplier uuid,p_reference text,
 p_manifest uuid,p_manifest_version uuid,p_payload jsonb
) RETURNS bigint LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_closure.purchase_amount_in_context(p_tenant,p_month,p_kind,p_currency,p_project,p_supplier,
   p_reference,p_manifest,p_manifest_version,p_payload,false)
$body$;

DO $consumer$
DECLARE v record; f text; patched text;
BEGIN
 FOR v IN SELECT * FROM (VALUES
 ('p6one_finance_closure.purchase_line_visible(p6one_finance_closure.purchase_lines,text)',
  $a$p_line.manifest_document_id,p_line.manifest_version_id,p_line.source_payload)$a$,
  $a$p_line.manifest_document_id,p_line.manifest_version_id,p_line.source_payload,
    p_permission='READ' AND p_line.attested_at IS NULL AND p_line.author_id=auth.uid())$a$),
 ('public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)',
  $a$(p_input->>'documentId')::uuid,
    (p_input->>'versionId')::uuid,p_input->'source')$a$,
  $a$(p_input->>'documentId')::uuid,
    (p_input->>'versionId')::uuid,p_input->'source',true)$a$)
 ) entry(signature,old_body,new_body) LOOP
  f:=replace(pg_get_functiondef(to_regprocedure(v.signature)),chr(13),'');
  IF strpos(f,v.old_body)=0 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_AUTHOR_COMMAND_ANCHOR %',v.signature; END IF;
  patched:=replace(replace(f,v.old_body,v.new_body),
    'p6one_finance_closure.purchase_amount(','p6one_finance_closure.purchase_amount_in_context(');
  IF v.signature LIKE 'public.%' THEN
   IF strpos(patched,$a$'lines',v_result,'locked'$a$)=0 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_AUTHOR_LIST_ANCHOR'; END IF;
   patched:=replace(patched,$a$'lines',v_result,'locked'$a$,
     $a$'lines',v_result,'authorReferences',p6one_finance_closure.purchase_author_references(p_tenant,p_month),'locked'$a$);
   IF strpos(patched,'candidate.attested_at IS NOT NULL AS attested,')=0 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_AUTHOR_LINK_ANCHOR'; END IF;
   patched:=replace(patched,'candidate.attested_at IS NOT NULL AS attested,',$a$candidate.attested_at IS NOT NULL AS attested,
    (NOT (candidate.attested_at IS NULL AND candidate.author_id=v_actor) OR (
      p6one_finance_closure.checklist_evidence_visible(p_tenant,candidate.manifest_document_id,candidate.manifest_version_id)
      AND NOT EXISTS(SELECT FROM jsonb_array_elements(candidate.source_payload->'evidence') piece
       WHERE p6one_finance_closure.checklist_evidence_visible(p_tenant,(piece->>'documentId')::uuid,(piece->>'versionId')::uuid) IS NOT TRUE)
    )) AS "canOpenEvidence",$a$);
  END IF;
  EXECUTE patched;
 END LOOP;
END
$consumer$;
COMMIT;
