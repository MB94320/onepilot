import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const target = "p6one_demo360_v25";
const timeMigrations = [
  ["20261023060000_p6one_resources_hr_canonical_time.sql", "4cac9969f584b6ec5388d1c3dcd5fa89a2f72b6617dbbbb244c11fb2054e1980"],
  ["20261023061000_p6one_resources_hr_time_audit_contract.sql", "ffbeb263ecb5030d6087bfbfe36d7f70fd8e4c21c10135bbcc95788ed2d09d24"],
  ["20261023084000_p6one_resources_hr_time_canonical_identity.sql", "87dd4c8f74aeb966cac1db3bf92383bcf11e854902290a24486ef3cb7e9d939d"],
  ["20261029100000_p6one_resources_hr_time_planning_context.sql", "a75ff9abcf3cb15a3c7f2dfcb3bf0880cfa1e6a7dc4946b8083f39c9d0229840"],
];
const auditMigration = ["20261014164708_p6one_quality_target_audit_engine.sql", "389e0379aac6bce40bf470bc4db7a56ec565327867a71da83e70a0a514814902"];
const auditColumns = [
  "ADD COLUMN IF NOT EXISTS template_snapshot jsonb",
  "ADD COLUMN IF NOT EXISTS workflow_stage text NOT NULL DEFAULT 'planned'",
];
const rpc = "public.p6one_hr_save_time_entries(uuid,jsonb)";
const timeFunctions = [rpc, "public.p6one_hr_canonical_time_boundary()", "public.p6one_hr_time_audit()"];
const timeGrant = "GRANT EXECUTE ON FUNCTION " + rpc + " TO authenticated;";

function readVerifiedMigration([name, expectedHash]) {
  const bytes = readFileSync(new URL("../supabase/migrations/" + name, import.meta.url));
  if (createHash("sha256").update(bytes).digest("hex") !== expectedHash) {
    throw new Error("DEMO_RH_AUDIT_SOURCE_CHANGED: " + name);
  }
  return bytes.toString("utf8").replaceAll("\r\n", "\n").trim();
}

function timeMigrationBody(source, index) {
  if (!source.startsWith("BEGIN;\n") || !source.endsWith("\nCOMMIT;")) {
    throw new Error("DEMO_RH_AUDIT_TRANSACTION_BOUNDARY_CHANGED");
  }
  const body = source.slice("BEGIN;\n".length, -"\nCOMMIT;".length);
  const grants = body.match(/^GRANT\b[^\n]*$/gm) ?? [];
  if (index === 0 ? grants.length !== 1 || grants[0] !== timeGrant : grants.length !== 0) {
    throw new Error("DEMO_RH_AUDIT_UNEXPECTED_GRANT");
  }
  return body.replace(timeGrant, "").replaceAll(/^NOTIFY pgrst,'reload schema';$/gm, "");
}

function auditColumnsSql() {
  const source = readVerifiedMigration(auditMigration);
  const definition = /^ALTER TABLE public\.project_audits\n([^;]+);$/m.exec(source)?.[1];
  if (!definition || auditColumns.some(column => !definition.split("\n").some(line => line.trim().replace(/,$/, "") === column))) {
    throw new Error("DEMO_RH_AUDIT_COLUMN_CONTRACT_CHANGED");
  }
  return "ALTER TABLE public.project_audits\n  " + auditColumns.join(",\n  ") + ";";
}

const preflight = `
DO $demo_scope$ BEGIN
  IF current_database() <> '${target}' THEN
    RAISE EXCEPTION 'DEMO_RH_AUDIT_TARGET_MISMATCH';
  END IF;
  IF to_regprocedure('auth.uid()') IS NULL
     OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'DEMO_RH_AUDIT_AUTHORITY_REQUIRED';
  END IF;
  IF to_regclass('public.uq_hr_time_activity_active_employee_project_day') IS NULL
     OR NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.hr_audit_logs'::regclass
                    AND conname = 'hr_audit_logs_entity_type_check')
     OR to_regprocedure('${rpc}') IS NOT NULL THEN
    RAISE EXCEPTION 'DEMO_RH_AUDIT_BASELINE_MISMATCH';
  END IF;
  IF EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.organizations)
     OR EXISTS (SELECT FROM public.hr_time_activity_entries) OR EXISTS (SELECT FROM public.project_audits) THEN
    RAISE EXCEPTION 'DEMO_RH_AUDIT_TARGET_HAS_DATA';
  END IF;
END $demo_scope$;
SET LOCAL p6one.rh_apply_target = '${target}';
`;

const quarantine = `
REVOKE ALL ON public.hr_time_activity_entries, public.hr_audit_logs, public.project_audits
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION ${timeFunctions.join(", ")}
  FROM PUBLIC, anon, authenticated, service_role;
DO $demo_quarantine$ BEGIN
  IF EXISTS (
    SELECT FROM (VALUES ('anon'),('authenticated'),('service_role')) AS roles(role_name)
    CROSS JOIN (VALUES ('public.hr_time_activity_entries'),('public.hr_audit_logs'),('public.project_audits')) AS sources(relation_name)
    WHERE has_table_privilege(role_name, relation_name, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
  ) OR EXISTS (
    SELECT FROM (VALUES ('anon'),('authenticated'),('service_role')) AS roles(role_name)
    CROSS JOIN unnest(ARRAY[${timeFunctions.map(name => "'" + name + "'").join(", ")}]) AS functions(signature)
    WHERE has_function_privilege(role_name, signature, 'EXECUTE')
  ) OR EXISTS (
    SELECT FROM pg_policy
    WHERE polrelid IN ('public.hr_time_activity_entries'::regclass,'public.hr_audit_logs'::regclass,'public.project_audits'::regclass)
      AND polpermissive
  ) THEN
    RAISE EXCEPTION 'DEMO_RH_AUDIT_QUARANTINE_FAILED';
  END IF;
END $demo_quarantine$;
`;

/** SQL fragment for the integrator’s existing transaction and local postgres role. This module never executes SQL. */
export function buildDemoRhAuditPackage() {
  return [
    preflight,
    ...timeMigrations.map((source, index) => timeMigrationBody(readVerifiedMigration(source), index)),
    auditColumnsSql(),
    quarantine,
  ].join("\n");
}
