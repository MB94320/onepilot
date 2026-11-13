import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {checkedDatabase} from "./p6one-demo360-rest-preflight.mjs";

const database = "p6one_demo360_v25";
const schema = "public";
const role = "authenticated";
const columns = {
  organizations:"id,name,slug,type,owner_user_id",
  organization_members:"organization_id,user_id,role,status,starts_at,ends_at,suspended_at,revoked_at",
  profiles:"id,email,full_name,role,avatar_url",
};
const functions = [
  "public.is_platform_superadmin()",
  "public.is_organization_member(uuid)",
  "public.p6one_authorize(uuid,text,text,text,uuid)",
];

const policySql = [
  "CREATE POLICY demo_context_read ON public.organizations FOR SELECT TO authenticated USING (",
  "  (SELECT auth.uid()) IS NOT NULL AND slug IN ('demo360-a','demo360-b') AND public.is_organization_member(id));",
  "CREATE POLICY demo_context_read ON public.organization_members FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);",
  "CREATE POLICY demo_context_read ON public.profiles FOR SELECT TO authenticated USING ((SELECT auth.uid())=id);",
].join("\n");

const expectedColumns = Object.entries(columns).flatMap(([table, list]) =>
  list.split(",").map(column=> "('"+table+"','"+column+"')")).join(",");
const expectedTables = Object.keys(columns).map(name=>"'"+name+"'").join(",");
const expectedFunctions = functions.map(name=>"'"+name+"'::regprocedure::oid").join(",");

const checks = [
  "DO $demo_acl$ BEGIN",
  " IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='demo_context_read' AND roles=ARRAY['authenticated']::name[] AND cmd='SELECT')<>3",
  " OR EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename IN ("+expectedTables+") AND policyname<>'demo_context_read')",
  " OR EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ("+expectedTables+") AND NOT relrowsecurity)",
  " THEN RAISE EXCEPTION 'Politiques de contexte inattendues'; END IF;",
  " IF EXISTS (SELECT FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p','v')",
  "  AND (has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')",
  "   OR has_any_column_privilege('authenticated',c.oid,'INSERT,UPDATE,REFERENCES')",
  "   OR has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))",
  " OR EXISTS (SELECT FROM pg_attribute a JOIN pg_class c ON a.attrelid=c.oid WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p','v') AND a.attnum>0 AND NOT a.attisdropped",
  "   AND has_column_privilege('authenticated',c.oid,a.attnum,'SELECT') IS DISTINCT FROM",
  "   EXISTS(SELECT FROM (VALUES "+expectedColumns+") allowed(table_name,column_name) WHERE allowed.table_name=c.relname AND allowed.column_name=a.attname))",
  " OR EXISTS (SELECT FROM pg_proc p WHERE p.pronamespace='public'::regnamespace",
  "  AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') IS DISTINCT FROM (p.oid IN ("+expectedFunctions+"))))",
  " OR has_schema_privilege('anon','public','USAGE') OR has_schema_privilege('authenticated','public','CREATE')",
  " THEN RAISE EXCEPTION 'Privilèges Data API hors liste de contexte'; END IF;",
  "END $demo_acl$;",
].join("\n");

const roleTest = [
  "SET LOCAL ROLE authenticated;",
  "DO $demo_role$ BEGIN",
  " IF auth.uid() IS NOT NULL OR NOT row_security_active('public.organizations') OR NOT row_security_active('public.organization_members') OR NOT row_security_active('public.profiles')",
  " OR EXISTS(SELECT id FROM public.organizations) OR EXISTS(SELECT organization_id FROM public.organization_members) OR EXISTS(SELECT id FROM public.profiles)",
  " OR public.is_platform_superadmin() OR EXISTS (SELECT FROM unnest(ARRAY['READ','WRITE','VALIDATE','APPROVE','SHARE','ADMIN','EXPORT']) permission",
  "  WHERE public.p6one_authorize('00000000-0000-0000-0000-000000000001','projects',permission) IS DISTINCT FROM false)",
  " THEN RAISE EXCEPTION 'Accès sans identité accordé'; END IF;",
  " BEGIN PERFORM company_id FROM public.profiles; RAISE EXCEPTION 'Colonne privée exposée'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
  " BEGIN UPDATE public.organizations SET name=name WHERE false; RAISE EXCEPTION 'Mutation de contexte exposée'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
  "END $demo_role$;",
  "RESET ROLE;",
].join("\n");

function execute(id, statement) {
  const result = spawnSync("docker",["--host","npipe:////./pipe/dockerDesktopLinuxEngine","exec","-i",id,
    "psql","-X","-w","-U","supabase_admin","-d",database,"-qAt","-v","ON_ERROR_STOP=1"],{input:statement,encoding:"utf8",windowsHide:true,timeout:15000});
  if (result.status!==0) throw Error(result.stderr?.trim()||"Contrôle Data API local impossible.");
  return result.stdout.trim();
}

function getState(id) {
  return JSON.parse(execute(id,
    "SELECT json_build_object('database',current_database(),'users',(SELECT count(*) FROM auth.users),'tenants',(SELECT count(*) FROM public.organizations),'context',EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND policyname='demo_context_read'));"));
}

function main(mode) {
  if (!["--rollback","--apply","--check"].includes(mode)) throw Error("Mode Data API DEMO attendu.");
  const id=checkedDatabase();
  const initial=getState(id);
  if (initial.database!==database||initial.users!==0||initial.tenants!==0) throw Error("Ce contrôle est réservé au banc DEMO vide.");
  if(mode==="--check" && !initial.context)throw Error("Droits de contexte DEMO absents.");
  if(mode!=="--check" && initial.context)throw Error("Le contexte est déjà appliqué. Utilisez --check.");
  const grantSql = [
    "GRANT USAGE ON SCHEMA "+schema+" TO "+role+";",
    ...Object.entries(columns).map(([name,list])=>"GRANT SELECT ("+list+") ON "+schema+"."+name+" TO "+role+";"),
    ...functions.map(signature=>"GRANT EXECUTE ON FUNCTION "+signature+" TO "+role+";"),
  ];
  const plan=mode==="--check"?[]:[policySql,...grantSql];
  const commit=mode==="--apply";
  execute(id,["BEGIN;",...plan,checks,roleTest,commit?"NOTIFY pgrst, 'reload schema';\nCOMMIT;":"ROLLBACK;"].join("\n"));
  const after=getState(id);
  if(after.context!==(commit||mode==="--check")||after.users!==0||after.tenants!==0)throw Error("État final du contexte inattendu.");
  console.log(JSON.stringify({database,mode,context:after.context,columns:18,policies:3,rpcs:3,roles:["authenticated"],noIdentityActionsDenied:7,tenants:0,users:0,workflows:"NOT_VERIFIED"}));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{main(process.argv[2]);}catch(error){console.error(error.message);process.exitCode=1;}
}
