const sources = [
  ["project_audits",true,3],
  ["project_audit_responses",true,3],
  ["project_audit_themes",false,2],
  ["project_audit_questions",false,2],
  ["project_audit_events",true,1],
];

const commands = [["select","r"],["insert","a"],["update","w"]];

function predicate(permission, projectScoped) {
  const feature = "auth.uid() IS NOT NULL AND public.p6_feature_authorized(organization_id,'quality.capa','"+permission+"')";
  if (!projectScoped) return feature;
  return feature+" AND public.p6one_authorize(organization_id,'projects','"+permission+"','project',project_id)";
}

const definitions = sources.flatMap(([table,projectScoped,allowedCommands]) => {
  return commands.slice(0,allowedCommands).map(([command,sqlCode]) => {
    const name = "demo_audit_"+command;
    const filter = predicate(command==="select"?"READ":"WRITE",projectScoped);
    const using = command==="insert" ? "" : " USING ("+filter+")";
    const check = command==="select" ? "" : " WITH CHECK ("+filter+")";
    return {table,name,sqlCode,sql:"CREATE POLICY "+name+" ON public."+table+" FOR "+command.toUpperCase()+" TO authenticated"+using+check+";"};
  });
});

export const auditRlsProbe = "(SELECT oid FROM pg_policy WHERE polrelid='public.project_audits'::regclass AND polname='demo_audit_select')";
export const auditRlsCount = definitions.length;

export const auditRlsCheck = [
  "DO $demo_audit_rls$ BEGIN",
  " IF "+auditRlsProbe+" IS NULL THEN RETURN; END IF;",
  " IF EXISTS (SELECT FROM (VALUES "+definitions.map(({table,name,sqlCode})=>"('"+table+"','"+name+"','"+sqlCode+"')").join(",")+") expected(table_name,policy_name,operation)",
  "   WHERE NOT EXISTS (SELECT FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid WHERE c.relnamespace='public'::regnamespace",
  "     AND c.relname=expected.table_name AND p.polname=expected.policy_name AND p.polcmd::text=expected.operation",
  "     AND c.relrowsecurity AND p.polroles=ARRAY['authenticated'::regrole::oid]))",
  "  OR EXISTS (SELECT FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid",
  "    WHERE c.relnamespace='public'::regnamespace AND c.relname IN ("+sources.map(([table])=>"'"+table+"'").join(",")+")",
  "      AND (p.polname NOT IN ('demo_audit_select','demo_audit_insert','demo_audit_update') OR p.polcmd='d'))",
  " THEN RAISE EXCEPTION 'Politiques Audit du banc non conformes'; END IF;",
  "END $demo_audit_rls$;",
].join("\n");

export function buildDemoAuditRls() {
  return [
    "DO $demo_audit_scope$ BEGIN",
    " IF current_database()<>'p6one_demo360_v25' OR "+auditRlsProbe+" IS NOT NULL",
    "  OR to_regprocedure('p6one_delivery.audit_record_guard()') IS NULL",
    "  OR EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.organizations)",
    " THEN RAISE EXCEPTION 'Préconditions RLS Audit manquantes'; END IF;",
    "END $demo_audit_scope$;",
    ...definitions.map(({sql})=>sql),
    auditRlsCheck,
  ].join("\n");
}
