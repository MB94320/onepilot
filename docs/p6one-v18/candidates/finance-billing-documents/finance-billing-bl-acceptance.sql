-- Local qualification candidate. Requires the issued BL snapshot and canonical GED schema.
-- Records a Finance officer's attestation against a private GED version. The
-- command neither verifies a cryptographic signature nor transmits a document.
BEGIN;

CREATE TABLE p6one_billing_drafts.bl_acceptances (
  organization_id uuid NOT NULL,
  bl_reference text NOT NULL,
  evidence_document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id),
  evidence_version_id uuid NOT NULL REFERENCES public.document_versions(id),
  evidence_binding jsonb NOT NULL CHECK (jsonb_typeof(evidence_binding)='object'),
  accepted_on date NOT NULL,
  customer_signer text NOT NULL,
  recorded_by uuid NOT NULL REFERENCES auth.users(id),
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,bl_reference),
  UNIQUE (organization_id,evidence_version_id),
  FOREIGN KEY (organization_id,bl_reference)
    REFERENCES p6one_billing_drafts.issued_references(organization_id,reference)
);
ALTER TABLE p6one_billing_drafts.bl_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.bl_acceptances FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_keep_bl_acceptance
BEFORE UPDATE OR DELETE ON p6one_billing_drafts.bl_acceptances
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.keep_issued_reference();

-- Return only the exact Storage identity. A linked catalogue entry with no
-- active private file is not acceptable, and an overwrite invalidates readiness.
CREATE FUNCTION p6one_billing_drafts.bl_evidence_binding(p_tenant uuid,p_bl uuid,p_document uuid,p_version uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT jsonb_build_object('objectId',file.id,'objectUpdatedAt',file.updated_at,
      'objectVersion',to_jsonb(file)->>'version', 'path',file.name,'bucket',file.bucket_id,
      'documentVersion',version.version_number,'fileMetadata',file.metadata)
  FROM public.platform_document_catalog document
  JOIN public.document_versions version
    ON version.organization_id=document.organization_id AND version.document_id=document.id
  CROSS JOIN LATERAL regexp_match(version.metadata->>'privateFileReference',
      '^storage://([a-z0-9][a-z0-9-]{0,62})/(.+)$') AS binding(parts)
  JOIN storage.buckets bucket ON bucket.id=binding.parts[1] AND bucket.public IS FALSE
  JOIN storage.objects file ON file.bucket_id=bucket.id AND file.name=binding.parts[2]
  WHERE document.organization_id=p_tenant AND document.id=p_document AND version.id=p_version
    AND document.module_key='finance' AND document.category='bl_client_acceptance'
    AND document.source_reference=p_bl::text AND document.status='approved' AND document.archived_at IS NULL
    AND version.status='ACTIVE' AND upper(document.file_format)='PDF'
    AND file.name ~ ('^'||p_tenant::text||'/'||p_document::text||'/'||p_version::text||'/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$')
    AND file.metadata->>'mimetype'='application/pdf'
    AND CASE WHEN file.metadata->>'size' ~ '^[0-9]{1,15}$' THEN (file.metadata->>'size')::numeric>0 ELSE false END
  FOR SHARE OF document,version,file,bucket
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_evidence_binding(uuid,uuid,uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_billing_drafts.read_accepted_bl_source(p_tenant uuid,p_reference text,p_approve boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_snapshot jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_reference IS NULL OR p_reference !~ '^BL-[1-9][0-9]{3}-[0-9]{3}$'
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
   OR (CASE WHEN p_approve THEN
       public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
       AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE
      ELSE p6one_finance_period.scope_allowed(p_tenant,'finance.billing','view') IS TRUE END) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT frozen.snapshot || jsonb_build_object('issuedAt',receipt.issued_at) INTO v_snapshot
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl';
 IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;

 IF NOT EXISTS (SELECT FROM public.external_organizations party
   WHERE party.organization_id=p_tenant AND party.id=(v_snapshot->>'clientId')::uuid
     AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') item
     CROSS JOIN LATERAL (VALUES(coalesce(item->>'projectId',v_snapshot->>'projectId'))) project(id)
     WHERE project.id IS NOT NULL AND (
       public.p6one_authorize(p_tenant,'projects','READ','project',project.id::uuid) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'finance','READ','project',project.id::uuid) IS NOT TRUE
       OR (p_approve AND public.p6one_authorize(p_tenant,'finance','APPROVE','project',project.id::uuid) IS NOT TRUE)))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') line
       WHERE line ? 'orderId' AND public.p6one_authorize(p_tenant,'commerce','READ','contract',(line->>'orderId')::uuid) IS NOT TRUE)
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_snapshot;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_billing_drafts.attest_bl_acceptance(
 p_tenant uuid,p_reference text,p_document uuid,p_version uuid,p_accepted_on date,p_customer_signer text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_snapshot jsonb;
 v_evidence jsonb;
 v_acceptance p6one_billing_drafts.bl_acceptances%ROWTYPE;
 v_signer text:=btrim(p_customer_signer);
BEGIN
 v_snapshot:=p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,true);
 IF p_document IS NULL OR p_version IS NULL OR p_accepted_on IS NULL OR NOT isfinite(p_accepted_on)
   OR p_accepted_on<((v_snapshot->>'issuedAt')::timestamptz AT TIME ZONE 'UTC')::date
   OR p_accepted_on>(statement_timestamp() AT TIME ZONE 'UTC')::date
   OR v_signer IS NULL OR length(v_signer) NOT BETWEEN 1 AND 160
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_INVALID' USING ERRCODE='22023'; END IF;
 IF public.p6one_authorize(p_tenant,'documents','READ','document',p_document) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','document',p_version) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM 1 FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND reference=p_reference FOR UPDATE;
 v_evidence:=p6one_billing_drafts.bl_evidence_binding(p_tenant,(v_snapshot->>'id')::uuid,p_document,p_version);
 IF v_evidence IS NULL THEN RAISE EXCEPTION 'BL_ACCEPTANCE_EVIDENCE_UNCONFIRMED' USING ERRCODE='22023'; END IF;

 SELECT * INTO v_acceptance FROM p6one_billing_drafts.bl_acceptances
 WHERE organization_id=p_tenant AND bl_reference=p_reference;
 IF FOUND THEN
   IF (v_acceptance.evidence_document_id,v_acceptance.evidence_version_id,v_acceptance.evidence_binding,
       v_acceptance.accepted_on,v_acceptance.customer_signer) IS DISTINCT FROM
      (p_document,p_version,v_evidence,p_accepted_on,v_signer)
   THEN RAISE EXCEPTION 'BL_ACCEPTANCE_IMMUTABLE' USING ERRCODE='PT409'; END IF;
 ELSE
   INSERT INTO p6one_billing_drafts.bl_acceptances(organization_id,bl_reference,evidence_document_id,
      evidence_version_id,evidence_binding,accepted_on,customer_signer,recorded_by)
    VALUES(p_tenant,p_reference,p_document,p_version,v_evidence,p_accepted_on,v_signer,auth.uid())
    RETURNING * INTO v_acceptance;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES(auth.uid(),p_tenant,'billing_bl.attest_acceptance','finance_billing_document_draft',(v_snapshot->>'id')::uuid,'success',
      jsonb_build_object('reference',p_reference,'documentId',p_document,'versionId',p_version,
        'acceptedOn',p_accepted_on,'proofKind','client_document_attested'));
 END IF;
 RETURN jsonb_build_object('reference',p_reference,'acceptedOn',v_acceptance.accepted_on,
   'recordedAt',v_acceptance.recorded_at,'proofKind','client_document_attested');
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.attest_bl_acceptance(uuid,text,uuid,uuid,date,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.attest_bl_acceptance(uuid,text,uuid,uuid,date,text) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_attest_bl_acceptance(
 p_tenant uuid,p_reference text,p_document uuid,p_version uuid,p_accepted_on date,p_customer_signer text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT p6one_billing_drafts.attest_bl_acceptance(p_tenant,p_reference,p_document,p_version,p_accepted_on,p_customer_signer)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_attest_bl_acceptance(uuid,text,uuid,uuid,date,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_attest_bl_acceptance(uuid,text,uuid,uuid,date,text) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.list_bl_acceptance_proofs(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_bl uuid;
 v_proofs jsonb;
BEGIN
 v_bl:=(p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,true)->>'id')::uuid;
 WITH eligible AS MATERIALIZED (
   SELECT doc.id AS document_id,doc.code,doc.title,version.id AS version_id,version.version_number
   FROM public.platform_document_catalog doc
   JOIN public.document_versions version
     ON version.organization_id=doc.organization_id AND version.document_id=doc.id
   WHERE doc.organization_id=p_tenant AND doc.module_key='finance' AND doc.category='bl_client_acceptance'
     AND doc.source_reference=v_bl::text AND doc.status='approved' AND doc.archived_at IS NULL
     AND version.status='ACTIVE' AND upper(doc.file_format)='PDF'
     AND public.p6one_authorize(p_tenant,'documents','READ','document',doc.id) IS TRUE
     AND public.p6one_authorize(p_tenant,'documents','READ','document',version.id) IS TRUE
   ORDER BY doc.code,doc.id,version.version_number DESC
   LIMIT 101
 ), proven AS (
   SELECT * FROM eligible
   WHERE p6one_billing_drafts.bl_evidence_binding(p_tenant,v_bl,document_id,version_id) IS NOT NULL
 )
 SELECT CASE WHEN (SELECT count(*) FROM eligible)>100 THEN NULL ELSE
   coalesce(jsonb_agg(jsonb_build_object('documentId',document_id,'versionId',version_id,
    'code',code,'title',title,'versionNumber',version_number) ORDER BY code,document_id,version_number DESC),'[]'::jsonb) END
 INTO v_proofs FROM proven;
 IF v_proofs IS NULL THEN RAISE EXCEPTION 'BL_EVIDENCE_LIST_TOO_WIDE' USING ERRCODE='PT422'; END IF;
 RETURN jsonb_build_object('reference',p_reference,'proofs',v_proofs);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.list_bl_acceptance_proofs(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.list_bl_acceptance_proofs(uuid,text) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_acceptance_proofs(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.list_bl_acceptance_proofs(p_tenant,p_reference)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_acceptance_proofs(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_acceptance_proofs(uuid,text) TO authenticated;
COMMIT;
