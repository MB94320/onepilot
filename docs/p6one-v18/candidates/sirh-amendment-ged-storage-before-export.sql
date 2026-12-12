BEGIN;
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure)) <> '3152cec5be97eb678b430de23779fedc'
 THEN RAISE EXCEPTION 'SIRH_GED_STORAGE_BASELINE_CHANGED'; END IF;
END
$guard$;
CREATE OR REPLACE FUNCTION p6one_demo_ged.object_allowed(p_name text, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  actor uuid := auth.uid();
  parts text[];
  tenant uuid;
  document uuid;
  version_id uuid;
  bound_reference text;
  export_allowed boolean;
  export_denied boolean;
BEGIN
  IF actor IS NULL OR p_name IS NULL OR p_write IS NULL THEN RETURN false; END IF;
  parts := string_to_array(p_name, '/');
  IF cardinality(parts) NOT IN (3,4) OR parts[cardinality(parts)] !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
    OR parts[1] !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    OR parts[2] !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    OR (cardinality(parts)=4 AND parts[3] !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$') THEN RETURN false;
  END IF;
  tenant := parts[1]::uuid;
  document := parts[2]::uuid;
  bound_reference := 'storage://p6one-demo360-private/'||p_name;
  IF cardinality(parts)=4 AND parts[4]='finance-source-evidence.pdf' THEN
    RETURN p6one_finance_closure.source_evidence_slot(tenant,NULL,p_name,
      CASE WHEN p_write THEN 'deposit' ELSE 'download' END,auth.uid()::text);
  END IF;
  IF cardinality(parts)=4 AND parts[4]='bank-attestation.pdf' THEN
    DECLARE
      bank_verdict boolean:=p6one_finance_period.bank_evidence_storage(tenant,document,parts[3]::uuid,p_name,p_write);
    BEGIN
      IF bank_verdict IS NOT NULL THEN RETURN bank_verdict; END IF;
    END;
  END IF;
  -- Expense receipts use the canonical GED path with receipt-specific authority.
  IF cardinality(parts)=4 AND parts[4]='expense-supporting.pdf' THEN
    DECLARE
      expense_verdict boolean:=p6one_finance_expense.line_evidence_storage_verdict(p_name,p_write);
    BEGIN
      IF expense_verdict IS NOT NULL THEN RETURN expense_verdict; END IF;
    END;
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.organization_members m WHERE m.organization_id=tenant AND m.user_id=actor
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at <= statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at > statement_timestamp())
  ) OR public.p6one_authorize(tenant,'documents',CASE WHEN p_write THEN 'WRITE' ELSE 'READ' END) IS NOT TRUE THEN RETURN false;
  END IF;

  -- Match download-reference/requireOrganizationAccess: explicit denial has precedence.
  SELECT coalesce(bool_or(effect='allow'),false) AND NOT coalesce(bool_or(effect='deny'),false),
         coalesce(bool_or(effect='deny'),false)
  INTO export_allowed,export_denied FROM (
    SELECT coalesce(to_jsonb(g)->>'effect','allow') AS effect
    FROM public.platform_access_grants g
    WHERE g.organization_id=tenant AND (g.user_id=actor OR g.employee_id=public.current_hr_employee_id(tenant))
      AND g.module_key='documents' AND g.status='active' AND g.archived_at IS NULL
      AND to_jsonb(g)->>'suspended_at' IS NULL
      AND (g.starts_at IS NULL OR g.starts_at <= statement_timestamp()) AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp())
      AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'catalogue'=ANY(g.submodule_keys))
      AND CASE WHEN jsonb_typeof(to_jsonb(g)->'action_keys')='array' AND to_jsonb(g)->'action_keys'<>'[]'::jsonb
        THEN (to_jsonb(g)->'action_keys') ? 'export' ELSE g.can_export END
  ) qualifying;

  -- A contractual deposit is not an export. Review reads stay bound to the
  -- named reviewer, exact PENDING version and existing explicit export denials.
  IF cardinality(parts)=4 AND parts[4]='contract-amendment.pdf' THEN
    IF NOT p_write AND (export_denied OR EXISTS (
      SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant AND g.user_id=actor
       AND g.module_key='documents' AND g.permission_key='EXPORT' AND g.effect='deny'
       AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
       AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
       AND ((g.scope_key='tenant' AND g.scope_id IS NULL)
          OR (g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id IN (document,parts[3]::uuid))))
    )) THEN RETURN false; END IF;
    RETURN p6one_hr_amendment_ged_private.storage_allowed(tenant,document,parts[3]::uuid,p_write);
  END IF;
  
  IF p_name='d3600000-0000-4000-8003-000000000000/886085a3-3921-475b-9f0d-8b12394494d7/3d3e6995-c908-4890-8fae-02b2d4f718f7/restitution-orion-v2.pdf' AND actor IN ('4ddde8a0-fd6e-44fe-87bf-44dcf49a0ad2'::uuid,'e7af808c-d543-4085-9f55-9279840bb5a0'::uuid,'206336aa-ad97-4f15-ba3e-0de7cd64ab13'::uuid)
    AND EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant AND g.user_id=actor
      AND g.module_key='documents' AND g.permission_key='EXPORT' AND g.scope_key='document' AND g.scope_id='3d3e6995-c908-4890-8fae-02b2d4f718f7'::uuid
      AND g.reason='ORION_GED_V2_TEMPORARY' AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND g.ends_at>statement_timestamp())
  THEN
    IF (p_write AND actor<>'4ddde8a0-fd6e-44fe-87bf-44dcf49a0ad2'::uuid) OR public.is_platform_superadmin() THEN RETURN false; END IF;
    BEGIN
      PERFORM p6one_session_read.require_active(true);
    EXCEPTION WHEN insufficient_privilege THEN RETURN false;
    END;
    IF EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=tenant AND g.user_id=actor
       AND g.module_key='documents' AND g.permission_key='EXPORT' AND g.effect='deny'
       AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
       AND ((g.scope_key='tenant' AND g.scope_id IS NULL)
          OR (g.scope_key='document' AND (g.scope_id IS NULL OR g.scope_id IN (document,'3d3e6995-c908-4890-8fae-02b2d4f718f7'::uuid)))))
    OR EXISTS (SELECT FROM public.platform_access_grants g WHERE g.organization_id=tenant
       AND (g.user_id=actor OR g.employee_id=public.current_hr_employee_id(tenant))
       AND g.module_key='documents' AND g.effect='deny' AND g.status='active'
       AND g.archived_at IS NULL AND g.suspended_at IS NULL AND g.starts_at<=statement_timestamp()
       AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
       AND (coalesce(cardinality(g.submodule_keys),0)=0 OR 'catalogue'=ANY(g.submodule_keys))
       AND CASE WHEN jsonb_typeof(to_jsonb(g)->'action_keys')='array' AND to_jsonb(g)->'action_keys'<>'[]'::jsonb
                THEN (to_jsonb(g)->'action_keys') ? 'export' ELSE g.can_export END)
    THEN RETURN false; END IF;
  ELSIF export_allowed IS NOT TRUE THEN
    IF p_write OR cardinality(parts)<>4 OR NOT p6one_demo_ged.managed_version_download(tenant,document,parts[3]::uuid)
    THEN RETURN false; END IF;
  END IF;
 
  IF cardinality(parts)=3 THEN
    RETURN EXISTS (SELECT FROM public.platform_document_catalog d WHERE d.id=document AND d.organization_id=tenant
      AND d.archived_at IS NULL AND btrim(d.download_url)=bound_reference);
  END IF;

  version_id := parts[3]::uuid;
  RETURN EXISTS (
    SELECT FROM public.document_versions v JOIN public.platform_document_catalog d
      ON d.id=v.document_id AND d.organization_id=v.organization_id
    WHERE v.id=version_id AND v.document_id=document AND v.organization_id=tenant AND d.archived_at IS NULL
      AND (v.status='ACTIVE' OR (p_write AND v.status IN ('DRAFT','PENDING')))
      AND v.metadata->>'privateFileReference'=bound_reference
  );
END $function$;
COMMIT;
