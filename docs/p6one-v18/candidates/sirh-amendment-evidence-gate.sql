-- Qualification-only guard. The amendment command stays closed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $precondition$
BEGIN
 IF to_regnamespace('p6one_hr_amendment_evidence_private') IS NOT NULL
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.canonical_audit_events'::regclass AND relrowsecurity)
 OR EXISTS(SELECT FROM pg_policy p WHERE p.polrelid='public.canonical_audit_events'::regclass
   AND p.polpermissive AND p.polcmd IN ('a','*')
   AND (0=ANY(p.polroles) OR 'authenticated'::regrole::oid=ANY(p.polroles) OR 'anon'::regrole::oid=ANY(p.polroles)))
 THEN RAISE EXCEPTION 'SIRH_AMENDMENT_EVIDENCE_LEDGER_NOT_CLOSED'; END IF;
END
$precondition$;

CREATE SCHEMA p6one_hr_amendment_evidence_private;
REVOKE ALL ON SCHEMA p6one_hr_amendment_evidence_private FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_hr_amendment_evidence_private.approved(
 p_tenant uuid,p_employee uuid,p_contract uuid,p_effective_on date,p_rate numeric,
 p_days jsonb,p_document uuid,p_version uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(
  SELECT FROM public.hr_employee_contracts c
  JOIN public.platform_document_catalog d ON (d.organization_id,d.id)=(c.organization_id,p_document)
  JOIN public.document_versions v ON (v.organization_id,v.document_id,v.id)=(d.organization_id,d.id,p_version)
  JOIN storage.buckets b ON b.id=split_part(v.metadata->>'privateFileReference','/',3) AND b.public IS FALSE
  JOIN storage.objects f ON f.bucket_id=b.id
     AND v.metadata->>'privateFileReference'='storage://'||f.bucket_id||'/'||f.name
  JOIN public.canonical_audit_events a ON (a.organization_id,a.target_id)=(v.organization_id,v.id)
  WHERE (c.organization_id,c.employee_id,c.id)=(p_tenant,p_employee,p_contract)
   AND d.module_key='resources' AND d.category='evidence' AND d.archived_at IS NULL
   AND lower(d.status) IN ('approved','published') AND lower(v.classification)='internal' AND v.status='ACTIVE'
   AND v.metadata->'hrContractAmendment'=jsonb_build_object(
      'contractId',p_contract,'employeeId',p_employee,'effectiveOn',p_effective_on,'activityRate',p_rate,'days',p_days)
   AND f.name=(p_tenant||'/'||p_document||'/'||p_version||'/contract-amendment.pdf')
   AND lower(f.metadata->>'mimetype')='application/pdf'
   AND nullif(coalesce(f.metadata->>'eTag',f.metadata->>'etag'),'') IS NOT NULL
   AND coalesce(nullif(f.owner_id,''),f.owner::text) IS NOT NULL
   AND a.action_key='hr.contract_amendment.document_approved' AND a.target_type='document_version' AND a.result='success'
   AND a.actor_user_id IS NOT NULL AND a.actor_user_id::text<>coalesce(nullif(f.owner_id,''),f.owner::text)
   AND a.occurred_at>=f.updated_at
   AND a.metadata=jsonb_build_object(
      'contractId',p_contract,'employeeId',p_employee,'effectiveOn',p_effective_on,'activityRate',p_rate,'days',p_days,
      'documentId',p_document,'versionId',p_version,'objectId',f.id,
      'uploadedBy',coalesce(nullif(f.owner_id,''),f.owner::text),'etag',coalesce(f.metadata->>'eTag',f.metadata->>'etag'))
 );
$fn$;
ALTER FUNCTION p6one_hr_amendment_evidence_private.approved(uuid,uuid,uuid,date,numeric,jsonb,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION p6one_hr_amendment_evidence_private.approved(uuid,uuid,uuid,date,numeric,jsonb,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
