BEGIN;
DO $fixture$
DECLARE tenant uuid; contract uuid; version uuid; document uuid; producer uuid; reviewer uuid;
 request record; rule uuid;
 purpose constant text:='Accès GED exact V11.2 · avenant synthétique EMP-000014';
BEGIN
 SELECT o.id,c.id,v.id,d.id INTO STRICT tenant,contract,version,document
 FROM public.organizations o
 JOIN public.hr_employees e ON e.organization_id=o.id AND e.employee_number='EMP-000014'
 JOIN public.hr_employee_contracts c ON c.organization_id=o.id AND c.employee_id=e.id AND c.is_active AND c.is_primary
 JOIN public.document_versions v ON v.organization_id=o.id
  AND v.metadata#>>'{hrContractAmendment,contractId}'=c.id::text
  AND v.metadata#>>'{hrContractAmendment,employeeId}'=e.id::text
 JOIN public.platform_document_catalog d ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
 WHERE o.slug='nexa-conseil' AND o.id::text LIKE 'd3600000-0000-4000-8002-%'
  AND c.weekly_hours=35 AND v.status='PENDING' AND d.phase='contract-amendment' AND d.status='review'
  AND v.metadata->>'source'='P6ONE_HR_CONTRACT_AMENDMENT'
  AND v.metadata#>>'{hrContractAmendment,effectiveOn}'='2027-04-01'
  AND v.metadata#>>'{hrAmendmentReservation,admission}'='canonical';
 SELECT u.id INTO STRICT producer FROM auth.users u JOIN public.organization_members m ON m.user_id=u.id
 WHERE m.organization_id=tenant AND m.role='owner' AND m.status='active' AND m.ends_at IS NULL
  AND m.revoked_at IS NULL AND m.suspended_at IS NULL AND m.starts_at<=statement_timestamp()
  AND u.email='nexa-conseil.owner@demo360.example.test'
  AND EXISTS(SELECT FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified');
 SELECT u.id INTO STRICT reviewer FROM auth.users u JOIN public.organization_members m ON m.user_id=u.id
 WHERE m.organization_id=tenant AND m.role='manager' AND m.status='active' AND m.ends_at IS NULL
  AND m.revoked_at IS NULL AND m.suspended_at IS NULL AND m.starts_at<=statement_timestamp()
  AND u.email='nexa-conseil.approver@demo360.example.test'
  AND EXISTS(SELECT FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified');
 IF producer=reviewer OR NOT EXISTS(
  SELECT FROM public.document_versions v WHERE v.id=version AND v.organization_id=tenant
   AND v.metadata#>>'{hrAmendmentReservation,depositor}'=producer::text
   AND v.metadata#>>'{hrAmendmentReservation,reviewer}' IS NULL
 ) THEN RAISE EXCEPTION 'SIRH_GED_INDEPENDENCE_REQUIRED'; END IF;
 FOR request IN SELECT * FROM (VALUES
  (producer,'READ',document),(producer,'READ',version),
  (reviewer,'READ',document),(reviewer,'READ',version),(reviewer,'APPROVE',version)
 ) rights(recipient,permission,object_id)
 LOOP
  IF EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant
     AND g.user_id=request.recipient AND g.module_key='documents' AND g.permission_key=request.permission
     AND ((g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id=request.object_id))
       OR (g.scope_key='tenant' AND g.scope_id IS NULL AND g.effect='deny'))
     AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp()))
  THEN RAISE EXCEPTION 'SIRH_GED_EXISTING_AUTHORITY_REVIEW_REQUIRED'; END IF;
  INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason)
  VALUES(tenant,request.recipient,'documents',request.permission,'document',request.object_id,'allow',purpose)
  RETURNING id INTO rule;
  INSERT INTO public.canonical_audit_events(organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(tenant,'admin.synthetic_amendment_document_access.provisioned','canonical_access_grant',rule,'success',
   jsonb_build_object('source','V11.2 DEMO synthetic role provisioning','userId',request.recipient,
    'contractId',contract,'documentId',document,'versionId',version,'permission',request.permission,'objectId',request.object_id));
 END LOOP;
END
$fixture$;
COMMIT;
