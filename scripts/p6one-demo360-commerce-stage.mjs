import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {checkedDatabase} from "./p6one-demo360-rest-preflight.mjs";
import {commerceCoreSql,commerceV1Sql} from "./p6one-demo360-commerce-package.mjs";

const bank="p6one_demo360_v25";
const functions=[
  "public.p6_business_read(uuid,text,integer)","public.p6_business_command(uuid,text,uuid,uuid,jsonb,text)",
  "public.p6_order_detail(uuid,uuid,integer)","public.p6_costing_detail(uuid,uuid,integer)",
  "public.p6_avv_detail(uuid,uuid)","public.p6_avv_command(uuid,text,uuid,uuid,jsonb,text)",
  "public.p6_ptf_detail(uuid,uuid,integer)","public.p6_ptf_command(uuid,text,uuid,uuid,jsonb,text)",
  "public.p6_generated_document(uuid,uuid,uuid,text,uuid,text)",
];
const apiSignatures=functions.map(s=>"'"+s+"'").join(",");
const receiptSql=[
  "SELECT json_build_object('database',current_database(),'tenants',(SELECT count(*) FROM public.organizations),",
  "'users',(SELECT count(*) FROM auth.users),'foreignKeys',(SELECT count(*) FROM pg_constraint WHERE contype='f' AND connamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace,'p6one_commercial'::regnamespace)),",
  "'privateTables',(SELECT count(*) FROM pg_class WHERE relnamespace='p6one_delivery'::regnamespace AND relkind IN ('r','p')),",
  "'privateRls',(SELECT count(*) FROM pg_class WHERE relnamespace='p6one_delivery'::regnamespace AND relkind IN ('r','p') AND relrowsecurity),",
  "'publicRpc',(SELECT count(*) FROM unnest(ARRAY["+apiSignatures+"]) n WHERE to_regprocedure(n) IS NOT NULL),",
  "'appExecute',(SELECT count(*) FROM unnest(ARRAY["+apiSignatures+"]) n CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r",
  " WHERE CASE WHEN to_regprocedure(n) IS NULL THEN false ELSE has_function_privilege(r,n,'EXECUTE') END),",
  "'privateUsage',has_schema_privilege('authenticated','p6one_delivery','USAGE'),",
  "'publicCreate',has_schema_privilege('postgres','public','CREATE'));",
].join("\n");

function execute(id,statement) {
  const result=spawnSync("docker",["--host","npipe:////./pipe/dockerDesktopLinuxEngine","exec","-i",id,
    "psql","-X","-w","-U","supabase_admin","-d",bank,"-qAt","-v","ON_ERROR_STOP=1"],
    {input:statement,encoding:"utf8",windowsHide:true,timeout:40000});
  if(result.status!==0)throw Error(result.stderr?.split(/\r?\n/).find(line=>line.startsWith("ERROR:"))||"Contrôle du paquet Commerce impossible.");
  return result.stdout.trim();
}

function part(sql) {
  const start="BEGIN;\n", end="NOTIFY pgrst, 'reload schema';\nCOMMIT;";
  if(!sql.startsWith(start)||!sql.endsWith(end))throw Error("Frontière transactionnelle Commerce inattendue.");
  return sql.slice(start.length,-end.length);
}

function state(id) { return JSON.parse(execute(id,receiptSql)); }
function requireState(result,rpcCount) {
  if(result.database!==bank||result.tenants!==0||result.users!==0||result.publicRpc!==rpcCount||
    result.privateTables!==result.privateRls||result.appExecute!==0||result.privateUsage||result.publicCreate){
    throw Error("État de quarantaine du paquet Commerce inattendu.");
  }
}

function main(mode) {
  if(!["--rollback","--apply","--check"].includes(mode))throw Error("Mode Commerce DEMO attendu.");
  const id=checkedDatabase();
  if(mode==="--check") {
    const current=state(id);
    requireState(current,functions.length);
    console.log(JSON.stringify({mode,...current}));
    return;
  }
  requireState(state(id),0);
  const commit=mode==="--apply";
  const result=JSON.parse(execute(id,[
    "BEGIN;",
    "DO $$ BEGIN PERFORM pg_advisory_xact_lock(hashtext('p6one_demo360_v25:commerce-v1-stage')); END $$;",
    part(commerceCoreSql()),part(commerceV1Sql()),receiptSql,
    commit?"NOTIFY pgrst, 'reload schema';\nCOMMIT;":"ROLLBACK;",
  ].join("\n")));
  requireState(result,functions.length);
  requireState(state(id),commit?functions.length:0);
  console.log(JSON.stringify({mode,...result,persisted:commit}));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{main(process.argv[2]);}catch(error){console.error(error.message);process.exitCode=1;}
}
