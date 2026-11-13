import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {checkedDatabase} from "./p6one-demo360-rest-preflight.mjs";
import {commerceV1ScopedAccessSql,commerceV1ScopedSignatures} from "./p6one-demo360-commerce-package.mjs";

const bank="p6one_demo360_v25";
const context=[
  "public.is_platform_superadmin()","public.is_organization_member(uuid)","public.p6one_authorize(uuid,text,text,text,uuid)",
];
const visible=[...commerceV1ScopedSignatures,...context];
const roles=["anon","authenticated","service_role"];
const exactColumns={
  organizations:"id,name,slug,type,owner_user_id",
  organization_members:"organization_id,user_id,role,status,starts_at,ends_at,suspended_at,revoked_at",
  profiles:"id,email,full_name,role,avatar_url",
  commercial_opportunities:"id,organization_id,commercial_outcome,outcome_recorded_at,outcome_details",
};
const wantedColumns=Object.entries(exactColumns).flatMap(([table,cols])=>cols.split(",").map(col=>"('"+table+"','"+col+"')")).join(",");
const wantedRoutines=visible.map(signature=>"'"+signature+"'::regprocedure::oid").join(",");
const checkSql=[
  "DO $demo_acl$ BEGIN",
  " IF current_database()<>'p6one_demo360_v25' OR EXISTS(SELECT FROM public.organizations) OR EXISTS(SELECT FROM auth.users)",
  " OR EXISTS (SELECT FROM pg_namespace n CROSS JOIN unnest(ARRAY["+roles.map(r=>"'"+r+"'").join(",")+"]) r WHERE n.nspname IN ('public','p6one_delivery')",
  "    AND (has_schema_privilege(r,n.oid,'USAGE') IS DISTINCT FROM (r='authenticated') OR has_schema_privilege(r,n.oid,'CREATE')))",
  " OR EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r",
  "    WHERE n.nspname IN ('public','p6one_delivery') AND has_function_privilege(r,p.oid,'EXECUTE') IS DISTINCT FROM (r='authenticated' AND p.oid IN ("+wantedRoutines+")))",
  " OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r",
  "    WHERE n.nspname IN ('public','p6one_delivery') AND c.relkind IN ('r','p','v')",
  "      AND (has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r,c.oid,'INSERT,UPDATE,REFERENCES')))",
  " OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid",
  "    CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r WHERE n.nspname IN ('public','p6one_delivery') AND c.relkind IN ('r','p','v') AND a.attnum>0 AND NOT a.attisdropped",
  "      AND has_column_privilege(r,c.oid,a.attnum,'SELECT') IS DISTINCT FROM (r='authenticated' AND n.nspname='public'",
  "        AND EXISTS(SELECT FROM (VALUES "+wantedColumns+") allowed(table_name,column_name) WHERE allowed.table_name=c.relname AND allowed.column_name=a.attname)))",
  " OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='commercial_opportunities' AND cmd='SELECT'",
  "        AND policyname='demo_commerce_registry_read' AND roles=ARRAY['authenticated']::name[])<>1",
  " OR EXISTS(SELECT FROM pg_class WHERE oid='public.commercial_opportunities'::regclass AND NOT relrowsecurity)",
  " THEN RAISE EXCEPTION 'DEMO_COMMERCE_ACL_OUTSIDE_EXACT_SCOPE'; END IF;",
  "END $demo_acl$;",
  "SET LOCAL ROLE authenticated;",
  "DO $demo_roles$ BEGIN",
  " IF auth.uid() IS NOT NULL OR EXISTS(SELECT id FROM public.commercial_opportunities) THEN RAISE EXCEPTION 'DEMO_COMMERCE_AUTH_REQUIRED'; END IF;",
  " BEGIN PERFORM public.p6_business_read('00000000-0000-0000-0000-000000000001','commerce',0); RAISE EXCEPTION 'DEMO_COMMERCE_ACCESS_WITHOUT_IDENTITY';",
  " EXCEPTION WHEN insufficient_privilege THEN NULL; END;",
  "END $demo_roles$;",
  "RESET ROLE;",
].join("\n");

function execute(id,statement) {
  const result=spawnSync("docker",["--host","npipe:////./pipe/dockerDesktopLinuxEngine","exec","-i",id,
    "psql","-X","-w","-U","supabase_admin","-d",bank,"-qAt","-v","ON_ERROR_STOP=1"],{input:statement,encoding:"utf8",windowsHide:true,timeout:25000});
  if(result.status!==0)throw Error(result.stderr?.split(/\r?\n/).find(line=>line.startsWith("ERROR:"))||"Contrôle des ACL Commerce impossible.");
  return result.stdout.trim();
}

function main(mode) {
  if(!["--rollback","--apply","--check"].includes(mode))throw Error("Mode ACL Commerce DEMO attendu.");
  const id=checkedDatabase();
  const commit=mode==="--apply";
  const ddl=mode==="--check"?[]:[commerceV1ScopedAccessSql().replace(/^BEGIN;\n/,"").replace(/\nCOMMIT;$/,""),"RESET ROLE;"];
  execute(id,["BEGIN;",...ddl,checkSql,commit?"NOTIFY pgrst, 'reload schema';\nCOMMIT;":"ROLLBACK;"].join("\n"));
  const state=execute(id,"SELECT has_function_privilege('authenticated','public.p6_business_read(uuid,text,integer)','EXECUTE');");
  if(state!==((commit||mode==="--check")?"t":"f"))throw Error("État final des ACL Commerce inattendu.");
  console.log(JSON.stringify({database:bank,mode,publicWorkflowRpcs:commerceV1ScopedSignatures.filter(s=>s.startsWith("public.")).length,opportunityColumns:5,appExecute:state==="t",anonymous:0,serviceRole:0,financeAndStorage:"CLOSED",tenants:0,users:0}));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{main(process.argv[2]);}catch(error){console.error(error.message);process.exitCode=1;}
}
