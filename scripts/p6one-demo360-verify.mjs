import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {assertDemoBankOrganizations} from './p6one-demo360-seed-state.mjs';
import {businessSchemaSql, businessSchemaReceipt} from './p6one-demo360-business-schema.mjs';

const database = 'p6one_resources_hr_20261022';
const container = database + '_db';
const localEngine = 'npipe:////./pipe/dockerDesktopLinuxEngine';
const catalogSql = `SELECT jsonb_build_object(
 'database', current_database(),
 'readOnly', current_setting('transaction_read_only') = 'on',
 'missingTables', COALESCE((
   SELECT jsonb_agg(name ORDER BY name)
   FROM unnest(ARRAY[
     'organizations','organization_members','profiles','hr_employees',
     'platform_plans','platform_plan_versions','platform_subscriptions',
     'canonical_plan_entitlements','canonical_role_permissions','canonical_access_grants',
     'platform_access_grants','platform_document_catalog','platform_ai_agents'
   ]) required(name)
   WHERE to_regclass('public.' || name) IS NULL
 ), '[]'::jsonb));`;
const fixtureSql = `WITH demo_tenants AS (
 SELECT id, slug, owner_user_id FROM public.organizations WHERE slug IN ('demo360-a','demo360-b')
), demo_members AS (
 SELECT m.organization_id, m.user_id, m.role, m.status, m.starts_at, m.ends_at, m.suspended_at, m.revoked_at
 FROM public.organization_members m JOIN demo_tenants t ON t.id = m.organization_id
), demo_plan AS (
 SELECT id, status, is_qa_only, is_public, self_service_enabled
 FROM public.platform_plans WHERE code = 'demo360-ged'
), demo_version AS (
 SELECT v.id, v.version, v.included_seats
 FROM public.platform_plan_versions v JOIN demo_plan p ON p.id = v.plan_id
), demo_subscriptions AS (
 SELECT s.organization_id, s.plan_version_id, s.status, s.is_current, s.reason
 FROM public.platform_subscriptions s
 WHERE s.organization_id IN (SELECT id FROM demo_tenants) OR s.plan_version_id IN (SELECT id FROM demo_version)
), demo_export_grants AS (
 SELECT g.organization_id, g.user_id, g.module_key, g.submodule_keys, g.action_keys, g.access_level, g.can_export, g.status
 FROM public.platform_access_grants g
 WHERE g.organization_id IN (SELECT id FROM demo_tenants) OR g.user_id IN (SELECT user_id FROM demo_members)
), demo_documents AS (
 SELECT d.organization_id, d.code, d.module_key, d.status, d.download_url IS NOT NULL AS has_file
 FROM public.platform_document_catalog d
 WHERE d.organization_id IN (SELECT id FROM demo_tenants) OR d.code IN ('DEMO360-DOC-A','DEMO360-DOC-B')
)
SELECT jsonb_build_object(
 'database', current_database(),
 'readOnly', current_setting('transaction_read_only') = 'on',
 'organizations', COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'slug', o.slug,
   'resources', (SELECT count(*) FROM public.hr_employees h WHERE h.organization_id = o.id)
 ) ORDER BY o.slug) FROM public.organizations o), '[]'::jsonb),
 'cataloguesProtected', (
   SELECT count(*) = 2 AND bool_and(c.relrowsecurity
     AND NOT has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
     AND has_table_privilege('authenticated', c.oid, 'SELECT')
     AND NOT has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE')
     AND EXISTS (
       SELECT 1 FROM pg_policies p
       WHERE p.schemaname = n.nspname AND p.tablename = c.relname
         AND p.policyname = c.relname || '_demo_canonical_read'
         AND p.cmd = 'SELECT' AND p.permissive = 'PERMISSIVE' AND p.roles = ARRAY['authenticated']::name[]
         AND regexp_replace(replace(replace(p.qual, 'public.', ''), '::text', ''), '[[:space:]()]', '', 'g')
           = 'is_organization_memberorganization_idANDp6one_authorizeorganization_id,''documents'',''READ'''
     ) AND NOT EXISTS (
       SELECT 1 FROM pg_policies p
       WHERE p.schemaname = n.nspname AND p.tablename = c.relname
         AND p.policyname <> c.relname || '_demo_canonical_read'
         AND p.cmd IN ('SELECT','ALL') AND p.roles && ARRAY['public','anon','authenticated']::name[]
     ))
   FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relname IN ('platform_document_catalog','platform_ai_agents')
 ) AND EXISTS (
   SELECT 1 FROM public.canonical_role_permissions
   WHERE role_key = 'member' AND module_key = 'documents' AND permission_key = 'READ'
 ),
 'observedTenants', (SELECT count(*) FROM demo_tenants),
 'occupied', (SELECT count(*) FROM demo_tenants) + (SELECT count(*) FROM demo_plan) + (SELECT count(*) FROM demo_documents),
 'checks', jsonb_build_object(
   'tenants', (SELECT count(*) = 2 AND count(DISTINCT owner_user_id) = 2 FROM demo_tenants),
   'memberships', (
     SELECT count(*) = 3 AND count(DISTINCT m.user_id) = 3 AND count(p.id) = 3
       AND count(*) FILTER (WHERE t.slug = 'demo360-a') = 2
       AND count(*) FILTER (WHERE t.slug = 'demo360-b') = 1
       AND count(*) FILTER (WHERE m.user_id = t.owner_user_id) = 2
       AND bool_and((m.role = 'member' AND m.status = 'active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
         AND m.starts_at <= statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at > statement_timestamp())) IS TRUE)
     FROM demo_members m JOIN demo_tenants t ON t.id = m.organization_id
     LEFT JOIN public.profiles p ON p.id = m.user_id
   ) AND NOT EXISTS (
     SELECT 1 FROM public.organization_members m WHERE m.user_id IN (SELECT user_id FROM demo_members)
     AND m.organization_id NOT IN (SELECT id FROM demo_tenants)
   ),
   'plan', (
     SELECT count(*) = 1 AND bool_and(status = 'active' AND is_qa_only AND NOT is_public AND NOT self_service_enabled) FROM demo_plan
   ) AND (SELECT count(*) = 1 AND bool_and(version = 1 AND included_seats = 3) FROM demo_version),
   'entitlements', (
     SELECT count(*) = 1 AND bool_and(entitlement_key = 'module.documents' AND enabled)
     FROM public.canonical_plan_entitlements WHERE plan_version_id IN (SELECT id FROM demo_version)
   ),
   'subscriptions', (
     SELECT count(*) = 2 AND count(DISTINCT s.organization_id) = 2 AND bool_and((t.id IS NOT NULL AND v.id IS NOT NULL
       AND s.status = 'active' AND s.is_current AND s.reason = 'DEMO360_SYNTHETIC_GED_BOUNDARY') IS TRUE)
     FROM demo_subscriptions s
     LEFT JOIN demo_tenants t ON t.id = s.organization_id LEFT JOIN demo_version v ON v.id = s.plan_version_id
   ),
   'documentGrants', (
     SELECT count(*) = 1 AND bool_and(t.slug = 'demo360-a' AND m.user_id IS NOT NULL
       AND g.user_id <> t.owner_user_id AND g.module_key = 'documents'
       AND g.submodule_keys = ARRAY['catalogue'] AND g.action_keys = ARRAY['export']
       AND g.access_level = 'view' AND g.can_export AND g.status = 'active')
     FROM demo_export_grants g LEFT JOIN demo_tenants t ON t.id = g.organization_id
     LEFT JOIN demo_members m ON m.organization_id = g.organization_id AND m.user_id = g.user_id
   ) AND NOT EXISTS (
     SELECT 1 FROM public.canonical_access_grants g
     WHERE g.organization_id IN (SELECT id FROM demo_tenants) OR g.user_id IN (SELECT user_id FROM demo_members)
   ),
   'documents', (
     SELECT count(*) = 2 AND count(DISTINCT d.organization_id) = 2
       AND bool_and((t.id IS NOT NULL AND d.code = CASE t.slug WHEN 'demo360-a' THEN 'DEMO360-DOC-A' ELSE 'DEMO360-DOC-B' END
         AND d.module_key = 'projects' AND d.status = 'draft' AND NOT d.has_file) IS TRUE)
     FROM demo_documents d LEFT JOIN demo_tenants t ON t.id = d.organization_id
   )
 ));`;
const fixtureChecks = ['tenants','memberships','plan','entitlements','subscriptions','documentGrants','documents'];

function localDocker(args, input) {
 const command = spawnSync('docker', ['--host', localEngine, ...args], {input, encoding: 'utf8', windowsHide: true});
 if (command.status !== 0) throw Error(args[0] === 'inspect' ? 'DEMO_BANK_UNAVAILABLE' : 'DEMO_READ_FAILED');
 return command.stdout.trim();
}

function readJson(docker, query) {
 const text = docker([
  'exec','-i','-e','PGOPTIONS=-c default_transaction_read_only=on',container,
  'psql','-X','-w','-U','postgres','-d',database,'-qAt','-v','ON_ERROR_STOP=1',
 ], 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n' + query + '\nROLLBACK;');
 let result;
 try { result = JSON.parse(text); } catch { throw Error('DEMO_READ_INVALID_RESPONSE'); }
 if (result?.database !== database || result.readOnly !== true) throw Error('DEMO_BANK_IDENTITY_MISMATCH');
 return result;
}

function assertDemoBankContainer(docker) {
 const identity = docker(['inspect','--format','{{.State.Running}}|{{index .Config.Labels "p6one.rh.target"}}',container], undefined);
 if (identity !== 'true|' + database) throw Error('DEMO_BANK_IDENTITY_MISMATCH');
}

/** Validates the existing bank's SQL surface without calling any application RPC or reading business rows. */
export function verifyDemoBusinessSchema(docker = localDocker) {
 assertDemoBankContainer(docker);
 return businessSchemaReceipt(readJson(docker, businessSchemaSql));
}

/** Verifies the existing two-tenant GED fixture only. Browser sessions and business scenarios need their own proof. */
export function verifyDemoFixture(docker = localDocker) {
 assertDemoBankContainer(docker);
 const catalog = readJson(docker, catalogSql);
 if (!Array.isArray(catalog.missingTables)) throw Error('DEMO_READ_INVALID_RESPONSE');
 if (catalog.missingTables.length) return {status:'DEMO_SCHEMA_INCOMPLETE', missingTableCount:catalog.missingTables.length};

 const fixture = readJson(docker, fixtureSql);
 assertDemoBankOrganizations(fixture.organizations);
 if (typeof fixture.cataloguesProtected !== 'boolean' || !Number.isInteger(fixture.occupied) || fixture.occupied < 0 ||
     !Number.isInteger(fixture.observedTenants) || fixture.observedTenants < 0 || fixture.observedTenants > 2 ||
     fixtureChecks.some(key => typeof fixture.checks?.[key] !== 'boolean')) throw Error('DEMO_READ_INVALID_RESPONSE');

 const base = {tenantCount:fixture.observedTenants, normalSessions:'NOT_VERIFIED', businessScenarios:'NOT_VERIFIED'};
 if (!fixture.cataloguesProtected) return {...base,status:'DEMO_GED_BOUNDARY_INCONSISTENT'};
 if (fixture.occupied === 0 && fixture.observedTenants === 0) return {...base,status:'DEMO_NOT_PROVISIONED'};
 const failedChecks = fixtureChecks.filter(key => !fixture.checks[key]);
 if (failedChecks.length || fixture.observedTenants !== 2) {
  return {...base,status:'DEMO_FIXTURE_INCONSISTENT',failedChecks};
 }
 return {...base,status:'DEMO_GED_FIXTURE_COHERENT'};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 try {
  const mode = process.argv[2];
  if (process.argv.length > 3 || (mode !== undefined && mode !== '--business-schema')) throw Error('DEMO_UNKNOWN_VERIFICATION_MODE');
  const result = mode === '--business-schema' ? verifyDemoBusinessSchema() : verifyDemoFixture();
  console.log(JSON.stringify(result));
  if (result.status.endsWith('_INCONSISTENT') || result.status === 'DEMO_BUSINESS_SCHEMA_INCOMPLETE') process.exitCode = 1;
 } catch (error) {
  const code = error instanceof Error && /^DEMO_[A-Z_]+$/.test(error.message) ? error.message : 'DEMO_VERIFICATION_FAILED';
  console.error(code);
  process.exitCode = 1;
 }
}
