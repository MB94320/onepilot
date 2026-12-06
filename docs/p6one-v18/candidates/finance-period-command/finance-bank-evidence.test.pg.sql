\set ON_ERROR_STOP on
\ir finance-collection-allocation.test.pg.sql
\ir finance-collection-allocation.sql
ALTER TABLE public.platform_document_catalog ADD COLUMN code text,ADD COLUMN title text,ADD COLUMN phase text,ADD COLUMN version text,ADD COLUMN updated_at timestamptz;
ALTER TABLE storage.objects ADD COLUMN owner_id text;
ALTER TABLE public.platform_document_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_catalogue ON public.platform_document_catalog TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_versions ON public.document_versions TO authenticated USING (true) WITH CHECK(true);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.platform_document_catalog,public.document_versions TO authenticated;
CREATE SCHEMA p6one_delivery;
CREATE FUNCTION p6one_delivery.next_number(uuid,text) RETURNS text LANGUAGE sql AS 'SELECT gen_random_uuid()::text';
DROP FUNCTION p6one_session_read.require_active(boolean);
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT auth.uid() WHERE current_setting('fixture.aal',true)='aal2'
$$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS 'SELECT false';
CREATE FUNCTION p6one_demo_ged.managed_version_download(uuid,uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS 'SELECT false';
CREATE SCHEMA p6one_finance_expense;
CREATE FUNCTION p6one_finance_expense.line_evidence_storage_verdict(text,boolean) RETURNS boolean LANGUAGE sql STABLE AS 'SELECT NULL::boolean';
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,status text,suspended_at timestamptz,revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz);
CREATE TABLE public.platform_access_grants(organization_id uuid,user_id uuid,employee_id uuid,module_key text,status text,archived_at timestamptz,
 submodule_keys text[],action_keys jsonb,can_export boolean,suspended_at timestamptz,effect text,starts_at timestamptz,ends_at timestamptz);
CREATE TABLE public.canonical_access_grants(organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,reason text,
 effect text,revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz);
ALTER FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RENAME TO fixture_bank_prior;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $3 IN ('APPROVE','VALIDATE') THEN current_setting('fixture.reviewer',true)='yes'
  ELSE public.fixture_bank_prior($1,$2,$3,$4,$5) END
$$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.p6one_authorize(p_tenant,p_module,p_permission,'tenant',NULL)
$$;

-- Restore the two whitespace-only lines of the exact DEMO predecessor at parse time.
DO $predecessor$
BEGIN
 EXECUTE replace(replace($definition$CREATE OR REPLACE FUNCTION p6one_demo_ged.object_allowed(p_name text, p_write boolean)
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
  SELECT coalesce(bool_or(effect='allow'),false) AND NOT coalesce(bool_or(effect='deny'),false)
  INTO export_allowed FROM (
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
@PAD_TWO@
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
@PAD_ONE@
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
END $function$
$definition$,'@PAD_TWO@',repeat(' ',2)),'@PAD_ONE@',' ');
END
$predecessor$;

\ir finance-bank-evidence.sql
\ir finance-bank-evidence-storage.sql
CREATE POLICY fixture_bank_storage ON storage.objects TO authenticated
 USING (p6one_demo_ged.object_allowed(name,false))
 WITH CHECK (owner_id=auth.uid()::text AND p6one_demo_ged.object_allowed(name,true));
GRANT USAGE ON SCHEMA storage,p6one_demo_ged,auth TO authenticated;
GRANT INSERT,SELECT ON storage.objects TO authenticated;
\set tenant '00000000-0000-0000-0000-000000000001'
\set project '00000000-0000-0000-0000-000000000101'
\set period '00000000-0000-0000-0000-000000000902'
\set writer '00000000-0000-0000-0000-000000000011'
\set reviewer '00000000-0000-0000-0000-000000000012'
\set reserve '00000000-0000-0000-0000-000000000951'
\set approve '00000000-0000-0000-0000-000000000952'
INSERT INTO public.organization_members VALUES
 (:'tenant',:'writer','active',NULL,NULL,'2000-01-01',NULL),(:'tenant',:'reviewer','active',NULL,NULL,'2000-01-01',NULL);
INSERT INTO public.platform_access_grants (organization_id,user_id,module_key,status,can_export,effect) VALUES
 (:'tenant',:'writer','documents','active',true,'allow'),
 (:'tenant',:'reviewer','documents','active',true,'allow');
CREATE FUNCTION pg_temp.bank_expect(query text,expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE query; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=expected THEN RETURN; END IF; RAISE; END;
 RAISE EXCEPTION 'expected SQLSTATE %',expected;
END $$;
CREATE FUNCTION pg_temp.bank_assert(ok boolean,message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION '%',message; END IF; END $$;

SET ROLE authenticated;
SELECT set_config('fixture.actor',:'writer',false);
SET fixture.aal='aal1';
SELECT pg_temp.bank_expect(format('select public.p6one_finance_bank_evidence(%L,%L,%L,%L,%L)',
 :'tenant',:'project',:'period','get','QA-BANK-001'),'42501');
SET fixture.aal='aal2';
SET fixture.reviewer='yes';
SELECT entry->>'path' AS file,entry->>'versionId' AS version,entry->>'documentId' AS document
 FROM public.p6one_finance_bank_evidence(:'tenant',:'project',:'period','reserve','QA-BANK-001',5,'2026-10-25',:'reserve',
  p_synthetic=>true) entry \gset
SELECT pg_temp.bank_assert(public.p6one_finance_bank_evidence(:'tenant',:'project',:'period','reserve','QA-BANK-001',
 5,'2026-10-25',:'reserve',p_synthetic=>true)->>'path'=:'file','reserve retries preserve the same object');
WITH attempted AS (UPDATE public.document_versions SET status='ACTIVE' WHERE id=:'version' RETURNING id)
SELECT pg_temp.bank_assert(NOT EXISTS(SELECT FROM attempted),'direct publication denied');
INSERT INTO storage.objects(id,bucket_id,name,owner_id,metadata,updated_at)
 VALUES(gen_random_uuid(),'p6one-demo360-private',:'file',:'writer','{"mimetype":"application/pdf","size":600}',clock_timestamp());
SELECT entry->>'objectId' AS object,entry->>'uploadedAt' AS uploaded
 FROM public.p6one_finance_bank_evidence(:'tenant',:'project',:'period','get','QA-BANK-001') entry \gset
SELECT pg_temp.bank_expect(format('select public.p6one_finance_bank_evidence(%L,%L,%L,%L,%L,NULL,NULL,%L,%L,%L,%L)',
 :'tenant',:'project',:'period','approve','QA-BANK-001',:'approve',:'version',:'object',:'uploaded'),'42501');
SELECT set_config('fixture.actor',:'reviewer',false);
SELECT pg_temp.bank_expect(format('select public.p6one_finance_bank_evidence(%L,%L,%L,%L,%L,NULL,NULL,%L,%L,%L,%L)',
 :'tenant',:'project',:'period','approve','QA-BANK-001',:'approve',:'version',:'object','2000-01-01'),'PT409');
SET fixture.proof='denied';
SELECT pg_temp.bank_expect(format('select public.p6one_finance_bank_evidence(%L,%L,%L,%L,%L,NULL,NULL,%L,%L,%L,%L)',
 :'tenant',:'project',:'period','approve','QA-BANK-001',:'approve',:'version',:'object',:'uploaded'),'42501');
SET fixture.proof='allowed';
SELECT pg_temp.bank_assert((SELECT count(*)=1 FROM storage.objects WHERE name=:'file'),'independent reviewer opens the exact object');
SELECT entry->>'auditId' AS bank_audit FROM public.p6one_finance_bank_evidence(:'tenant',:'project',:'period','approve',
 'QA-BANK-001',NULL,NULL,:'approve',:'version',:'object',:'uploaded') entry \gset
SELECT pg_temp.bank_assert(public.p6one_finance_bank_evidence(:'tenant',:'project',:'period','get','QA-BANK-001')->>'state'='approved',
 'approved state persists');
RESET ROLE;
SELECT updated_at AS baseline,collected_amount AS before_collection FROM public.project_financial_periods WHERE id=:'period' \gset
SET ROLE authenticated;
SELECT set_config('fixture.actor',:'writer',false);
SELECT pg_temp.bank_assert((public.p6one_finance_collection_allocation(:'tenant',:'project',:'period','record',gen_random_uuid(),
 :'baseline',5,'2026-10-25','QA-BANK-001')->>'collected')::numeric=:'before_collection'::numeric+5,
 'the explicit allocation, and only that command, updates the actual collection total');
SELECT entry->>'path' AS pending_file
 FROM public.p6one_finance_bank_evidence(:'tenant',:'project',:'period','reserve','QA-BANK-PENDING',3,'2026-10-25',gen_random_uuid(),
  p_synthetic=>true) entry \gset
SELECT pg_temp.bank_assert(p6one_demo_ged.object_allowed(:'pending_file',true),'reserved upload is ready before rollback');
RESET ROLE;
\ir finance-bank-evidence-rollback.sql
SELECT pg_temp.bank_assert(EXISTS(SELECT FROM public.document_versions WHERE id=:'version' AND status='ACTIVE')
 AND EXISTS(SELECT FROM storage.objects WHERE id=:'object')
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE id=:'bank_audit' AND action_key='finance.collection.evidence.approve'),
 'rollback preserves the approved proof and closes new commands');
SET ROLE authenticated;
SELECT pg_temp.bank_assert(NOT p6one_demo_ged.object_allowed(:'pending_file',true),'rollback closes remaining pending uploads');
RESET ROLE;
SELECT 'FINANCE_BANK_EVIDENCE_EXACT_PASS';
