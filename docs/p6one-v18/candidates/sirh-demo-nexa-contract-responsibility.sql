BEGIN;
DO $fixture$
DECLARE tenant uuid; recipient uuid; contract uuid; rule uuid;
 purpose constant text:='Responsabilité contractuelle DEMO V11.2 · EMP-000014';
BEGIN
 IF to_regprocedure('p6one_hr_amendment_ged_private.can_read_contract_terms(uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'SIRH_CONTRACT_SCOPE_REQUIRED'; END IF;
 SELECT o.id,m.user_id,c.id INTO STRICT tenant,recipient,contract
 FROM public.organizations o
 JOIN public.organization_members m ON m.organization_id=o.id
 JOIN auth.users u ON u.id=m.user_id
 JOIN public.hr_employees e ON e.organization_id=o.id AND e.employee_number='EMP-000014'
 JOIN public.hr_employee_contracts c ON c.organization_id=e.organization_id AND c.employee_id=e.id
 WHERE o.slug='nexa-conseil' AND o.id::text LIKE 'd3600000-0000-4000-8002-%'
  AND u.email='nexa-conseil.owner@demo360.example.test' AND m.role='owner'
  AND m.status='active' AND m.starts_at<=statement_timestamp() AND m.ends_at IS NULL
  AND m.revoked_at IS NULL AND m.suspended_at IS NULL
  AND EXISTS(SELECT FROM auth.mfa_factors f WHERE f.user_id=m.user_id AND f.status='verified')
  AND c.is_active AND c.is_primary AND c.status='active' AND c.weekly_hours=35;
 IF EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant
  AND g.user_id=recipient AND g.module_key='resources' AND g.permission_key='READ'
  AND ((g.scope_key='contract' AND (g.scope_id IS NULL OR g.scope_id=contract))
   OR (g.scope_key='reporting' AND (g.scope_id IS NULL OR g.scope_id=tenant))
   OR (g.scope_key='tenant' AND g.scope_id IS NULL AND g.effect='deny'))
  AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
 ) THEN RAISE EXCEPTION 'SIRH_CONTRACT_GRANT_REVIEW_REQUIRED'; END IF;
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,reason)
 VALUES(tenant,recipient,'resources','READ','contract',contract,'allow',purpose) RETURNING id INTO rule;
 INSERT INTO public.canonical_audit_events(organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(tenant,'admin.synthetic_contract_access.provisioned','canonical_access_grant',rule,'success',
  jsonb_build_object('source','V11.2 DEMO synthetic role provisioning','userId',recipient,'contractId',contract,'employeeNumber','EMP-000014'));
END
$fixture$;
COMMIT;
