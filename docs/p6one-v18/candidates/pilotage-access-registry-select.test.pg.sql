\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL instance.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $sql$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $sql$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
 AS $sql$ SELECT jsonb_build_object('aal',current_setting('fixture.aal',true)) $sql$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE plpgsql
 AS $fixture$
 BEGIN
  IF current_setting('fixture.session',true) IS DISTINCT FROM 'active' THEN
   RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
 END
 $fixture$;
REVOKE ALL ON FUNCTION p6one_session_read.require_active(boolean) FROM PUBLIC,authenticated;
CREATE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql
 AS $fixture$
 SELECT CASE
  WHEN org <> '10000000-0000-0000-0000-000000000001' THEN NULL
  WHEN auth.uid() = '20000000-0000-0000-0000-000000000001' THEN 'external'
  WHEN auth.uid() = '20000000-0000-0000-0000-000000000002' THEN 'tenant_owner'
  ELSE NULL
 END
 $fixture$;
CREATE FUNCTION public.current_hr_employee_id(org uuid) RETURNS uuid LANGUAGE sql
 AS $sql$ SELECT NULL::uuid $sql$;
CREATE FUNCTION public.p6one_authorize(org uuid, module text, action text) RETURNS boolean LANGUAGE sql
 AS $fixture$
 SELECT public.current_organization_role(org) IS NOT NULL AND (
   (module = 'pilotage' AND action = 'READ' AND current_setting('fixture.licence',true) = 'enabled')
    OR (module = 'admin' AND action = 'ADMIN' AND public.current_organization_role(org) = 'tenant_owner'
      AND current_setting('fixture.admin',true) = 'enabled')
 )
 $fixture$;
CREATE TABLE public.platform_access_grants (
 id integer PRIMARY KEY, organization_id uuid, user_id uuid, employee_id uuid,
 module_key text, submodule_keys text[]
);
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.platform_access_grants TO authenticated;
CREATE POLICY prior_finance_policy ON public.platform_access_grants FOR SELECT TO authenticated
 USING (module_key='finance' AND user_id=auth.uid() AND current_organization_role(organization_id) IS NOT NULL);
INSERT INTO public.platform_access_grants VALUES
 (1,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',NULL,'pilotage',ARRAY['accès & partage']),
 (2,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',NULL,'pilotage',ARRAY['objectifs']),
 (3,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003',NULL,'pilotage',ARRAY['accès & partage']),
 (4,'10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',NULL,'pilotage',ARRAY['accès & partage']),
 (5,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',NULL,'finance',ARRAY['finance.billing']);
\ir pilotage-access-registry-select.sql

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
SET fixture.aal = 'aal2';
SET fixture.session = 'active';
SET fixture.licence = 'enabled';
SET fixture.admin = 'enabled';
DO $proof$
BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[1,5]
 THEN RAISE EXCEPTION 'Delegated scope, other tenant, other user, sibling and legacy'; END IF;
 IF has_table_privilege('authenticated','public.platform_access_grants','INSERT')
   OR has_table_privilege('authenticated','public.platform_access_grants','UPDATE')
   OR has_table_privilege('authenticated','public.platform_access_grants','DELETE')
 THEN RAISE EXCEPTION 'Candidate granted a mutation'; END IF;
END
$proof$;

SET fixture.aal = 'aal1';
DO $proof$
BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[5]
 THEN RAISE EXCEPTION 'AAL1 decision'; END IF;
END
$proof$;
SET fixture.aal = 'aal2';
SET fixture.session = 'revoked';
DO $proof$
BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[5]
 THEN RAISE EXCEPTION 'Revoked session decision'; END IF;
END
$proof$;

SET fixture.session = 'active';
SET fixture.licence = 'disabled';
DO $proof$
BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[5]
 THEN RAISE EXCEPTION 'Canonical READ decision'; END IF;
END
$proof$;
SET fixture.licence = 'enabled';
SET fixture.uid = '20000000-0000-0000-0000-000000000002';
DO $proof$
BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[1,2,3]
 THEN RAISE EXCEPTION 'Authorized administrator inventory'; END IF;
END
$proof$;
SET fixture.admin = 'disabled';
DO $proof$
BEGIN
 IF EXISTS (SELECT FROM public.platform_access_grants)
 THEN RAISE EXCEPTION 'Separate canonical admin deny'; END IF;
END
$proof$;
RESET ROLE;
\ir pilotage-access-registry-select-rollback.sql
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
DO $proof$
BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[5]
 THEN RAISE EXCEPTION 'Rollback or legacy policy'; END IF;
 RAISE NOTICE 'PASS Pilotage registry scope, active AAL2, licence, admin, isolation and rollback';
END
$proof$;
RESET ROLE;
