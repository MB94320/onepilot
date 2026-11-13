import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {businessSchemaSql, businessSchemaReceipt} from "./p6one-demo360-business-schema.mjs";
import {buildDemoRhAuditPackage} from "./p6one-demo360-rh-audit-package.mjs";
import {auditRlsCheck, auditRlsCount, auditRlsProbe, buildDemoAuditRls} from "./p6one-demo360-audit-rls.mjs";
import {auditEngineCheck, auditEngineProbe, buildDemoAuditEngine} from "./p6one-demo360-audit-engine.mjs";
import {demo360ProjectQualityPackage} from "./p6one-demo360-project-quality-package.mjs";

const bank = "p6one_demo360_v25";
const image = "sha256:e09e93a61ed1560caf4be79c9eb29401875bea74b12aec4657cb08bf34ea3a13";
const container = "p6one_demo360_v25_db";
const dockerHost = "npipe:////./pipe/dockerDesktopLinuxEngine";
const baseline = new URL("../supabase-canonical/supabase/migrations/20260701000000_canonical_public_baseline.sql", import.meta.url);
const baselineHash = "31b3d4bb8809292a2f48922c9e0897545cab9dfc1b48592f0215f9d5e40a6fe5";

function docker(args, input) {
  const result = spawnSync("docker", ["--host", dockerHost, ...args], {input, encoding: "utf8", maxBuffer: 8_000_000});
  if (result.status !== 0) throw new Error(result.stderr?.trim() || result.error?.message || "Échec de la commande Docker");
  return result.stdout.trim();
}

function validateTarget() {
  const fields = docker(["inspect","--format",
    '{{.Name}}|{{index .Config.Labels "p6one.demo.target"}}|{{.State.Running}}|{{.Image}}|{{.HostConfig.NetworkMode}}|{{len .HostConfig.PortBindings}}|{{range .Mounts}}{{.Name}}:{{.Destination}}{{end}}',container]);
  if (fields !== "/" + container + "|" + bank + "|true|" + image + "|none|0|p6one_demo360_v25_pgdata:/var/lib/postgresql/data") {
    throw new Error("La cible ne correspond pas au banc isolé approuvé.");
  }
}

function sql(input) {
  return docker(["exec","-i",container,"psql","-X","-w","-U","supabase_admin","-d",bank,"-qAt","-v","ON_ERROR_STOP=1"],input);
}

const start = [
  "BEGIN;",
  "DO $$ BEGIN",
  "  IF current_database() <> 'p6one_demo360_v25' OR to_regclass('public.organizations') IS NOT NULL OR EXISTS (SELECT FROM auth.users) THEN",
  "    RAISE EXCEPTION 'Banc DEMO non vierge ou identité incorrecte';",
  "  END IF;",
  "END $$;",
  "REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated, service_role;",
  "GRANT USAGE, CREATE ON SCHEMA public TO postgres;",
  "SET LOCAL ROLE postgres;",
  "ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;",
  "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;",
  "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;",
  "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;",
].join("\n");

const verify = [
  "REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;",
  "REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;",
  "REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;",
  "DO $$ DECLARE relation record; BEGIN",
  "  FOR relation IN SELECT c.relname,c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v') LOOP",
  "    IF relation.relkind='v' THEN EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)',relation.relname);",
  "    ELSE EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation.relname); END IF;",
  "  END LOOP;",
  "  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p')) <> EXPECTED_TABLES THEN RAISE EXCEPTION 'Décompte des tables inattendu'; END IF;",
  "  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='v' AND 'security_invoker=true'=ANY(c.reloptions)) <> 8 THEN RAISE EXCEPTION 'Décompte des vues inattendu'; END IF;",
  "  IF EXISTS (SELECT FROM public.organizations) OR EXISTS (SELECT FROM auth.users) THEN RAISE EXCEPTION 'Données inattendues'; END IF;",
  "  IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity) THEN RAISE EXCEPTION 'RLS manquante'; END IF;",
  "  IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS r(role_name) WHERE n.nspname='public' AND c.relkind IN ('r','p','v') AND (has_table_privilege(r.role_name,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r.role_name,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) THEN RAISE EXCEPTION 'Droit table inattendu'; END IF;",
  "  IF EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS r(role_name) WHERE n.nspname='public' AND has_function_privilege(r.role_name,p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'Droit RPC inattendu'; END IF;",
  "END $$;",
  "RESET ROLE;",
  "REVOKE CREATE ON SCHEMA public FROM postgres;",
  "DO $$ BEGIN IF EXISTS (SELECT FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name) WHERE has_schema_privilege(r.role_name,'public','USAGE,CREATE')) THEN RAISE EXCEPTION 'Schema public exposé'; END IF; END $$;",
  "SELECT json_build_object('database',current_database(),'tables',count(*) FILTER (WHERE c.relkind IN ('r','p')),'views',count(*) FILTER (WHERE c.relkind='v'),'rls_tables',count(*) FILTER (WHERE c.relkind IN ('r','p') AND c.relrowsecurity),'organizations',(SELECT count(*) FROM public.organizations),'users',(SELECT count(*) FROM auth.users)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public';",
].join("\n");

function reviewedDdl() {
  const bytes = readFileSync(baseline);
  if (createHash("sha256").update(bytes).digest("hex") !== baselineHash) throw new Error("Empreinte du socle canonique modifiée.");
  const source = bytes.toString("utf8");
  const withoutAcl = source.replace(/^(?:GRANT|REVOKE) [^\r\n]*;\r?$/gm,"");
  const policyStart = withoutAcl.indexOf("CREATE POLICY ");
  if (policyStart < 0) throw new Error("Le bloc de politiques historiques a changé.");
  let removed = 0;
  const ddl = withoutAcl.replace(/^CREATE POLICY [^;]+;\r?$/gm,() => { removed++; return ""; });
  if (removed !== 269 || /^CREATE POLICY /m.test(ddl)) throw new Error("Le retrait du bloc de politiques historiques est incomplet.");
  return ddl;
}

const coreSources = [
  ["20260920000100_admin_saas_control_plane_v1.sql", "fa9263f8c3a0109b28c99d10425c45d35aaa2da8f15e58c8e1f503ec136a9bb9",
    "CREATE TABLE IF NOT EXISTS public.platform_plans (", "ALTER TABLE public.organization_admin_capacity"],
  ["20260930000200_p6one_v18_lot1_canonical_core.sql", "25eb916f06b694f26e669af65f90801eae0f1b3eb8471753869c4257909844bf",
    "CREATE TABLE public.canonical_status_registry (", "-- Founder-global access is server-trusted"],
];

function reviewedFragments(sources, directory = "../supabase/migrations/") {
  return sources.map(([file, hash, first, last]) => {
    const bytes = readFileSync(new URL(directory + file, import.meta.url));
    if (createHash("sha256").update(bytes).digest("hex") !== hash) throw new Error("Empreinte modifiée : " + file);
    const source = bytes.toString("utf8");
    const start = source.indexOf(first);
    const end = source.indexOf(last, start);
    if (start < 0 || end < 0) throw new Error("Bornes introuvables : " + file);
    return source.slice(start, end);
  }).join("\n");
}

function reviewedCore() {
  return reviewedFragments(coreSources) + [
    "CREATE UNIQUE INDEX platform_subscriptions_one_current_per_org ON public.platform_subscriptions(organization_id) WHERE is_current;",
    "DO $$ BEGIN",
    " IF EXISTS (SELECT FROM public.platform_plans) OR EXISTS (SELECT FROM public.platform_subscriptions)",
    "   OR EXISTS (SELECT FROM public.commercial_opportunities) OR EXISTS (SELECT FROM public.canonical_access_grants)",
    "   OR NOT EXISTS (SELECT FROM public.canonical_role_registry) THEN RAISE EXCEPTION 'Socle des registres inattendu'; END IF;",
    "END $$;",
  ].join("\n");
}

const authoritySources = [
  ["20260909000200_superadmin_foundation.sql", "f87b847385386bc97cb81a65221dc1b2041bb1bf54da87170384eaa93619d480",
    "DO $preflight$", "-- Contract every new object"],
  ["20260930000200_p6one_v18_lot1_canonical_core.sql", "25eb916f06b694f26e669af65f90801eae0f1b3eb8471753869c4257909844bf",
    "CREATE OR REPLACE FUNCTION public.current_organization_role(target_organization_id uuid)", "-- Plans and immutable versions."],
];

function reviewedAuthority() {
  return "SET LOCAL check_function_bodies = on;\n" + reviewedFragments(authoritySources) + [
    "DO $$ BEGIN",
    " IF auth.uid() IS NOT NULL OR EXISTS (SELECT FROM public.platform_superadmins) OR EXISTS (SELECT FROM public.authorization_audit_logs)",
    "   OR public.is_platform_superadmin() OR public.p6one_authorize(NULL,'projects','READ','tenant',NULL)",
    "   OR public.p6one_authorization_decision(NULL,'projects','READ','tenant',NULL)->>'code' IS DISTINCT FROM 'FORBIDDEN'",
    "   THEN RAISE EXCEPTION 'Contrat d’autorité hors session inattendu'; END IF;",
    "END $$;",
  ].join("\n");
}

const verifyDelivery = [
  "DO $$ DECLARE role_name text; BEGIN",
  " IF to_regnamespace('p6one_delivery') IS NULL THEN RETURN; END IF;",
  " IF (SELECT count(*) FROM pg_class WHERE relnamespace='p6one_delivery'::regnamespace AND relkind='r' AND relrowsecurity) <> 5",
  "    OR EXISTS (SELECT FROM pg_class WHERE relnamespace='p6one_delivery'::regnamespace AND relkind='r' AND NOT relrowsecurity) THEN",
  "   RAISE EXCEPTION 'Périmètre privé Projet–Qualité inattendu'; END IF;",
  " FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP",
  "   IF has_schema_privilege(role_name,'p6one_delivery','USAGE,CREATE')",
  "     OR EXISTS (SELECT FROM pg_class WHERE relnamespace='p6one_delivery'::regnamespace AND relkind IN ('r','v') AND (has_table_privilege(role_name,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(role_name,oid,'SELECT,INSERT,UPDATE,REFERENCES')))",
  "     OR EXISTS (SELECT FROM pg_class WHERE relnamespace='p6one_delivery'::regnamespace AND CASE WHEN relkind='S' THEN has_sequence_privilege(role_name,oid,'USAGE,SELECT,UPDATE') ELSE false END)",
  "     OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='p6one_delivery'::regnamespace AND has_function_privilege(role_name,oid,'EXECUTE'))",
  "   THEN RAISE EXCEPTION 'Périmètre privé Projet–Qualité exposé'; END IF;",
  " END LOOP;",
  "END $$;",
].join("\n");

function reviewedProjectQuality() {
  return "SET LOCAL check_function_bodies = on;\n" + demo360ProjectQualityPackage().sql + "\n" + verifyDelivery + "\n" + [
    "DO $$ BEGIN",
    " BEGIN PERFORM public.p6_project_record_detail(NULL,NULL); RAISE EXCEPTION 'Lecture dossier sans identité ouverte';",
    " EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
    " BEGIN PERFORM public.p6_project_requirement_detail(NULL,NULL); RAISE EXCEPTION 'Lecture exigences sans identité ouverte';",
    " EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
    "END $$;",
  ].join("\n");
}

const profilePassword = "SELECT FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='password'";
const objectiveForeignKey = "SELECT FROM pg_constraint WHERE conrelid='public.pilotage_objective_measurements'::regclass AND conname='pilotage_objective_measurements_tenant_objective_fkey'";

function reviewedHardening() {
  const source = reviewedFragments([[
    "20260909000100_security_baseline_alignment.sql", "a4a31a8b46018c77894b0a6f5b76a12416ba3bf467131f75094cac09c01a1310",
    "ALTER TABLE public.profiles DROP COLUMN IF EXISTS password;", "DROP POLICY IF EXISTS",
  ]]);
  return [
    "DO $$ BEGIN",
    " IF to_regnamespace('p6one_delivery') IS NULL OR EXISTS(SELECT FROM public.profiles)",
    "    OR NOT EXISTS(" + profilePassword + ") OR NOT EXISTS(" + objectiveForeignKey + " AND NOT convalidated)",
    " THEN RAISE EXCEPTION 'Préconditions du durcissement local manquantes'; END IF;",
    "END $$;",
    source,
    "ALTER TABLE public.pilotage_objective_measurements VALIDATE CONSTRAINT pilotage_objective_measurements_tenant_objective_fkey;",
    "DO $$ BEGIN IF EXISTS(" + profilePassword + ") OR NOT EXISTS(" + objectiveForeignKey + " AND convalidated)",
    " THEN RAISE EXCEPTION 'Contrôle du durcissement local en échec'; END IF; END $$;",
  ].join("\n");
}

const featureCandidate = "P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql";
const featureHash = "b417d5aab68f8889ddeb250f4fa8b94c31b0474f7e66aa95d5d6878a6d6b63f2";
const featureFragments = [
  ["CREATE TABLE p6one_commercial.feature_catalog(", "ALTER TABLE p6one_commercial.pricing_versions"],
  ["INSERT INTO public.canonical_entitlement_registry(", "-- New launch v3"],
  ["INSERT INTO p6one_commercial.feature_catalog(", "-- Trigger guards"],
  ["CREATE FUNCTION p6one_commercial.feature_entitled(", "-- Harden the existing recalculation RPC"],
  ["CREATE FUNCTION p6one_commercial.feature_authorized(", "REVOKE ALL ON FUNCTION public.p6_feature_authorized"],
];

const verifyFeature = [
  "DO $$ DECLARE role_name text; BEGIN",
  " IF to_regnamespace('p6one_commercial') IS NULL THEN RETURN; END IF;",
  " IF NOT EXISTS (SELECT FROM pg_class WHERE oid='p6one_commercial.feature_catalog'::regclass AND relrowsecurity)",
  "    OR (SELECT count(*) FROM p6one_commercial.feature_catalog) <> 33",
  "    OR (SELECT count(*) FROM pg_class WHERE relnamespace='p6one_commercial'::regnamespace AND relkind IN ('r','p','v','S')) <> 1",
  "    OR (SELECT count(*) FROM pg_proc WHERE pronamespace='p6one_commercial'::regnamespace) <> 2",
  "    OR NOT EXISTS (SELECT FROM pg_proc WHERE oid='public.p6_feature_authorized(uuid,text,text)'::regprocedure AND NOT prosecdef)",
  " THEN RAISE EXCEPTION 'Contrat des capacités local incomplet'; END IF;",
  " FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP",
  "   IF has_schema_privilege(role_name,'p6one_commercial','USAGE,CREATE')",
  "     OR has_table_privilege(role_name,'p6one_commercial.feature_catalog','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')",
  "     OR has_any_column_privilege(role_name,'p6one_commercial.feature_catalog','SELECT,INSERT,UPDATE,REFERENCES')",
  "     OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='p6one_commercial'::regnamespace AND has_function_privilege(role_name,oid,'EXECUTE'))",
  "   THEN RAISE EXCEPTION 'Autorité commerciale exposée'; END IF;",
  " END LOOP;",
  "END $$;",
].join("\n");

function reviewedFeature() {
  const sources = featureFragments.map(([first,last])=>[featureCandidate,featureHash,first,last]);
  const sql = reviewedFragments(sources, "../docs/p6one-v18/candidates/");
  return [
    "SET LOCAL check_function_bodies = on;",
    "DO $$ BEGIN IF to_regnamespace('p6one_delivery') IS NULL OR EXISTS(" + profilePassword + ")",
    "  OR NOT EXISTS(" + objectiveForeignKey + " AND convalidated)",
    "  OR EXISTS(SELECT FROM public.platform_plans) OR EXISTS(SELECT FROM public.platform_subscriptions)",
    "  THEN RAISE EXCEPTION 'Préconditions de l’autorité commerciale manquantes'; END IF; END $$;",
    "CREATE SCHEMA p6one_commercial;",
    sql,
    "ALTER TABLE p6one_commercial.feature_catalog ENABLE ROW LEVEL SECURITY;",
    "REVOKE ALL ON SCHEMA p6one_commercial FROM PUBLIC, anon, authenticated, service_role;",
    "REVOKE ALL ON ALL TABLES IN SCHEMA p6one_commercial FROM PUBLIC, anon, authenticated, service_role;",
    "REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_commercial FROM PUBLIC, anon, authenticated, service_role;",
    verifyFeature,
    "DO $$ BEGIN IF auth.uid() IS NOT NULL",
    " OR public.p6_feature_authorized(NULL,'quality.capa','READ') IS DISTINCT FROM false",
    " OR public.p6_feature_authorized(NULL,'ai.synthesis','READ') IS DISTINCT FROM false",
    " OR public.p6_feature_authorized(NULL,'unknown','READ') IS DISTINCT FROM false",
    " THEN RAISE EXCEPTION 'Capacité accordée sans identité ou abonnement'; END IF; END $$;",
  ].join("\n");
}

const timeCostSource = [
  ["20261022211247_p6one_resources_hr_transaction_contract.sql", "dae7834225335e936dec82df73acba84159d4b5a0d307413fe23b6fc7e213ccf",
    "CREATE FUNCTION public.p6one_hr_apply_resource_patch(", "-- Extend the single create RPC"],
  ["20261026001341_p6one_resources_hr_cost_currency_snapshot.sql", "95800399312cfbd7b58784b2b85b582a9853c91fd202375408e78be8c6a18cb7",
    "ALTER TABLE public.hr_employee_contracts ADD COLUMN cost_currency", "NOTIFY pgrst"],
];
const timeCostColumns = "SELECT FROM information_schema.columns WHERE table_schema='public' AND ((table_name='hr_employee_contracts' AND column_name='cost_currency') OR (table_name='hr_time_activity_entries' AND column_name IN ('cost_currency','purchase_currency','expense_currency','cost_contract_id','cost_reference_recorded_at')))";
const timeCostProbe = "(CASE WHEN EXISTS(" + timeCostColumns + ") THEN 1 END)";

function reviewedTimeCost() {
  return [
    "SET LOCAL check_function_bodies = on;",
    "DO $$ BEGIN IF to_regnamespace('p6one_commercial') IS NULL OR to_regprocedure('public.p6one_hr_save_time_entries(uuid,jsonb)') IS NULL",
    "  OR to_regprocedure('public.p6one_hr_canonical_time_boundary()') IS NULL OR to_regprocedure('public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb)') IS NOT NULL",
    "  OR EXISTS(SELECT FROM public.hr_time_activity_entries) OR EXISTS(SELECT FROM public.hr_employee_contracts)",
    "  THEN RAISE EXCEPTION 'Préconditions des devises Temps manquantes'; END IF; END $$;",
    reviewedFragments(timeCostSource),
    "DO $$ BEGIN IF (SELECT count(*) FROM (" + timeCostColumns.replace('SELECT FROM','SELECT column_name FROM') + ") AS cost_columns) <> 6",
    "  OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.hr_time_activity_entries'::regclass AND conname='hr_time_activity_entries_cost_contract_id_fkey' AND convalidated)",
    "  OR EXISTS (SELECT FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum WHERE d.adrelid IN ('public.hr_time_activity_entries'::regclass,'public.hr_employee_contracts'::regclass) AND a.attname IN ('cost_currency','purchase_currency','expense_currency'))",
    "  THEN RAISE EXCEPTION 'Contrat des devises Temps non conforme'; END IF; END $$;",
  ].join("\n");
}

function verifyPersisted() {
  validateTarget();
  const result = sql([
    "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;",
    "DO $$ BEGIN IF current_database() <> 'p6one_demo360_v25' OR to_regclass('public.canonical_status_registry') IS NULL THEN RAISE EXCEPTION 'Cible ou socle incomplet'; END IF; END $$;",
    "WITH roles(role_name) AS (VALUES ('anon'),('authenticated'),('service_role')), relations AS (SELECT c.* FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public') SELECT json_build_object('database',current_database(),'authority_present',to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NOT NULL,'rh_audit_present',to_regprocedure('public.p6one_hr_save_time_entries(uuid,jsonb)') IS NOT NULL,'project_quality_present',to_regnamespace('p6one_delivery') IS NOT NULL,'tables',count(*) FILTER (WHERE c.relkind IN ('r','p')),'rls_tables',count(*) FILTER (WHERE c.relkind IN ('r','p') AND c.relrowsecurity),'views',count(*) FILTER (WHERE c.relkind='v'),'views_invoker',count(*) FILTER (WHERE c.relkind='v' AND 'security_invoker=true'=ANY(c.reloptions)), 'organizations',(SELECT count(*) FROM public.organizations),'users',(SELECT count(*) FROM auth.users),'policies',(SELECT count(*) FROM pg_policies WHERE schemaname='public'),'rh_restrictive_policies',(SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='hr_time_activity_entries' AND permissive='RESTRICTIVE' AND policyname IN ('rh_time_read_boundary','rh_time_insert_boundary','rh_time_update_boundary','rh_time_delete_boundary')), 'roles_with_schema_access',(SELECT count(*) FROM roles WHERE has_schema_privilege(role_name,'public','USAGE,CREATE')), 'exposed_tables',(SELECT count(*) FROM relations t CROSS JOIN roles WHERE t.relkind IN ('r','p','v') AND has_table_privilege(role_name,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')), 'exposed_columns',(SELECT count(*) FROM relations t CROSS JOIN roles WHERE t.relkind IN ('r','p','v') AND has_any_column_privilege(role_name,t.oid,'SELECT,INSERT,UPDATE,REFERENCES')), 'exposed_sequences',(SELECT count(*) FROM relations t CROSS JOIN roles WHERE CASE WHEN t.relkind='S' THEN has_sequence_privilege(role_name,t.oid,'SELECT,UPDATE,USAGE') ELSE false END), 'exposed_routines',(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN roles WHERE n.nspname='public' AND has_function_privilege(role_name,p.oid,'EXECUTE'))) FROM relations c;",
    verifyDelivery,
    verifyFeature,
    auditEngineCheck,
    auditRlsCheck,
    "SELECT json_build_object( 'foreign_keys',(SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','p6one_delivery','p6one_commercial') AND c.contype='f'), 'unvalidated_foreign_keys',(SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','p6one_delivery','p6one_commercial') AND c.contype='f' AND NOT c.convalidated), 'temporary_create_remaining',has_database_privilege('postgres',current_database(),'CREATE'), 'feature_authority_present',to_regprocedure('public.p6_feature_authorized(uuid,text,text)') IS NOT NULL,  'tenant_grants',(SELECT count(*) FROM public.canonical_access_grants), 'subscriptions',(SELECT count(*) FROM public.platform_subscriptions));",
    "SELECT json_build_object('legacy_profile_password_column',EXISTS(" + profilePassword + "),'objective_fk_validated',EXISTS(" + objectiveForeignKey + " AND convalidated),'audit_engine_present'," + auditEngineProbe + " IS NOT NULL,'audit_rls_present'," + auditRlsProbe + " IS NOT NULL,'time_cost_present'," + timeCostProbe + " IS NOT NULL);",
    businessSchemaSql,
    "ROLLBACK;",
  ].join("\n"));
  const [security, readiness, hardening, catalogue] = result.split(/\r?\n/).map(line=>JSON.parse(line));
  const business = businessSchemaReceipt(catalogue);
  const blockers = new Map();
  for (const domain of business.domains) for (const blocker of domain.blockers) {
    blockers.set([blocker.name,blocker.issue,blocker.column].join("|"),blocker);
  }
  const structuralGaps = [...blockers.values()].filter(blocker=>blocker.issue.startsWith("MISSING_"));
  const expectedTables = security.authority_present ? 103 : 101;
  const expectedPolicies = security.rh_audit_present ? 4 : 0;
  if (security.tables !== expectedTables || security.rls_tables !== expectedTables || security.views !== 8 || security.views_invoker !== 8
      || security.policies !== expectedPolicies + (hardening.audit_rls_present ? auditRlsCount : 0) || security.rh_restrictive_policies !== expectedPolicies
      || [security.organizations,security.users,security.roles_with_schema_access,
        security.exposed_tables,security.exposed_columns,security.exposed_sequences,security.exposed_routines].some(count=>count !== 0)) {
    throw new Error("L’état en quarantaine du socle n’est plus conforme.");
  }
  if (readiness.temporary_create_remaining || readiness.tenant_grants !== 0 || readiness.subscriptions !== 0) {
    throw new Error("Le périmètre des privilèges ou abonnements du banc a changé.");
  }
  console.log(JSON.stringify({security,readiness,hardening,checkedObjects:business.checkedObjects,structuralGaps,
    readyToProvision:false, normalSessions:business.normalSessions,businessScenarios:business.businessScenarios}));
}

function verifyRolePreflight() {
  validateTarget();
  const result = sql([
    "BEGIN;",
    "DO $$ BEGIN IF current_database()<>'p6one_demo360_v25' OR " + auditEngineProbe + " IS NULL",
    " OR EXISTS(SELECT FROM auth.users) OR EXISTS(SELECT FROM public.organizations) THEN RAISE EXCEPTION 'Cible du contrôle de rôle inattendue'; END IF; END $$;",
    "SET LOCAL ROLE anon;",
    "DO $$ BEGIN",
    " BEGIN PERFORM id FROM public.project_audits LIMIT 1; RAISE EXCEPTION 'Lecture anonyme ouverte'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
    "END $$;",
    "RESET ROLE;",
    "SET LOCAL ROLE authenticated;",
    "DO $$ BEGIN",
    " BEGIN PERFORM id FROM public.project_audits LIMIT 1; RAISE EXCEPTION 'Lecture directe ouverte'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
    " BEGIN UPDATE public.project_audits SET workflow_stage='validated' WHERE false; RAISE EXCEPTION 'Écriture directe ouverte'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
    " BEGIN PERFORM public.refresh_project_audit_score(NULL); RAISE EXCEPTION 'RPC Audit direct ouvert'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
    "END $$;",
    "RESET ROLE;",
    "GRANT USAGE ON SCHEMA public TO authenticated;",
    "SET LOCAL ROLE postgres;",
    "GRANT USAGE ON SCHEMA p6one_commercial TO authenticated;",
    "GRANT EXECUTE ON FUNCTION public.p6one_authorize(uuid,text,text,text,uuid),public.p6_feature_authorized(uuid,text,text),p6one_commercial.feature_authorized(uuid,text,text) TO authenticated;",
    "GRANT SELECT ON public.project_audits,public.project_audit_responses,public.project_audit_themes,public.project_audit_questions,public.project_audit_events TO authenticated;",
    "RESET ROLE;",
    "SET LOCAL ROLE authenticated;",
    "DO $$ BEGIN",
    " IF auth.uid() IS NOT NULL OR EXISTS (SELECT FROM unnest(ARRAY['READ','WRITE','APPROVE','EXPORT']) permission",
    "   WHERE public.p6one_authorize('00000000-0000-0000-0000-000000000001','quality',permission) IS DISTINCT FROM false",
    "      OR public.p6_feature_authorized('00000000-0000-0000-0000-000000000001','quality.capa',permission) IS DISTINCT FROM false)",
    " THEN RAISE EXCEPTION 'L’autorité a accordé une permission sans identité'; END IF;",
    " IF EXISTS(SELECT FROM unnest(ARRAY['public.project_audits','public.project_audit_responses','public.project_audit_themes','public.project_audit_questions','public.project_audit_events']) source WHERE NOT row_security_active(source::regclass))",
    " OR EXISTS(SELECT FROM public.project_audits) OR EXISTS(SELECT FROM public.project_audit_responses) OR EXISTS(SELECT FROM public.project_audit_themes) OR EXISTS(SELECT FROM public.project_audit_questions) OR EXISTS(SELECT FROM public.project_audit_events)",
    " THEN RAISE EXCEPTION 'La RLS Audit est inactive ou a laissé lire des lignes sans identité'; END IF;",
    "END $$;",
    "ROLLBACK;",
  ].join("\n"));
  if (result) throw Error("Sortie inattendue du contrôle de rôle.");
  const closed = sql("SELECT NOT has_schema_privilege('authenticated','public','USAGE') AND NOT has_schema_privilege('authenticated','p6one_commercial','USAGE') AND NOT has_function_privilege('authenticated','public.p6one_authorize(uuid,text,text,text,uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','public.p6_feature_authorized(uuid,text,text)','EXECUTE');");
  if (closed !== "t") throw Error("Les privilèges temporaires ont persisté.");
  console.log(JSON.stringify({database:bank,sqlRoles:["anon","authenticated"],directDenials:4,identityDenials:8,rlsAuditRelations:5,temporaryPrivilegesRolledBack:true,normalSessions:"NOT_VERIFIED"}));
}

function main(mode) {
  if (mode === "--verify") return verifyPersisted();
  if (mode === "--role-preflight") return verifyRolePreflight();
  const stages = {
    "": {probe:"to_regclass('public.organizations')",tables:83,ddl:reviewedDdl},
    core: {probe:"to_regclass('public.canonical_status_registry')",prior:83,tables:101,ddl:reviewedCore},
    authority: {probe:"to_regclass('public.platform_superadmins')",prior:101,tables:103,ddl:reviewedAuthority},
    "rh-audit": {probe:"to_regprocedure('public.p6one_hr_save_time_entries(uuid,jsonb)')",prior:103,tables:103,ddl:buildDemoRhAuditPackage},
    "project-quality": {probe:"to_regnamespace('p6one_delivery')",prior:103,tables:103,ddl:reviewedProjectQuality,privateSchema:true},
    hardening: {probe:"(CASE WHEN NOT EXISTS(" + profilePassword + ") THEN 1 END)",prior:103,tables:103,ddl:reviewedHardening},
    "audit-rls": {probe:auditRlsProbe,prior:103,tables:103,ddl:buildDemoAuditRls},
    "audit-engine": {probe:auditEngineProbe,prior:103,tables:103,ddl:()=>buildDemoAuditEngine()+"\n"+verifyDelivery},
    "time-cost": {probe:timeCostProbe,prior:103,tables:103,ddl:reviewedTimeCost},
    feature: {probe:"to_regnamespace('p6one_commercial')",prior:103,tables:103,ddl:reviewedFeature,privateSchema:true},
  };
  const match = /^--(?:(core|authority|rh-audit|project-quality|hardening|feature|time-cost|audit-engine|audit-rls)-)?(apply|rollback)$/.exec(mode);
  if (!match) throw new Error("Mode de socle ou --verify requis.");
  const [,stageName="",action] = match;
  const {probe,prior,tables:expectedTables,ddl:buildDdl,privateSchema} = stages[stageName];
  const apply = action === "apply";
  let preamble = prior === undefined ? start : start.replace(
    "to_regclass('public.organizations') IS NOT NULL",
    "to_regclass('public.organizations') IS NULL OR " + probe + " IS NOT NULL OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p')) <> " + prior + " OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='v' AND 'security_invoker=true'=ANY(c.reloptions)) <> 8",
  );
  let close = verify;
  if (privateSchema) {
    preamble = preamble.replace("SET LOCAL ROLE postgres;", "GRANT CREATE ON DATABASE p6one_demo360_v25 TO postgres;\nSET LOCAL ROLE postgres;");
    close = close.replace("RESET ROLE;", "RESET ROLE;\nREVOKE CREATE ON DATABASE p6one_demo360_v25 FROM postgres;");
  }
  validateTarget();
  const ddl = buildDdl();
  const result = sql([preamble, ddl, close.replace("EXPECTED_TABLES", String(expectedTables)), apply ? "COMMIT;" : "ROLLBACK;"].join("\n"));
  const rows = result.split(/\r?\n/);
  const receipt = JSON.parse(rows.at(-1));
  if (receipt.tables !== expectedTables || receipt.views !== 8 || receipt.rls_tables !== expectedTables || receipt.organizations !== 0 || receipt.users !== 0) {
    throw new Error("Décompte du socle inattendu.");
  }
  const exists = sql("SELECT (" + probe + " IS NOT NULL)::text;");
  if (exists !== String(apply)) throw new Error("Vérification de fin de transaction inattendue.");
  console.log(JSON.stringify({mode,baselineSha256:baselineHash,...receipt,persisted:exists==="true"}));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv[2]); } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
