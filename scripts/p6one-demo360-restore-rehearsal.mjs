import {createHash, randomBytes} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {financeCloneAccessSql} from "./p6one-demo360-finance-clone.mjs";
import {commerceCoreSql,commerceV1Sql,commerceV1ScopedAccessSql} from "./p6one-demo360-commerce-package.mjs";
import {checkIdentityClone} from "./p6one-demo360-identity-clone.mjs";
import {checkedDatabase} from "./p6one-demo360-rest-preflight.mjs";

const bank="p6one_demo360_v25";
const scratch=bank+"_restore_v252";
const image="sha256:e09e93a61ed1560caf4be79c9eb29401875bea74b12aec4657cb08bf34ea3a13";
const dataPath="/var/lib/postgresql/data";

function docker(args,{input,encoding="utf8",env,timeout=20000}={}){
  return spawnSync("docker",["--host","npipe:////./pipe/dockerDesktopLinuxEngine",...args],
    {input,encoding,env,timeout,maxBuffer:18_000_000,windowsHide:true});
}

function run(args, options) {
  const result=docker(args,options);
  if(result.status!==0){
    const message=String(result.stderr??"");
    const reason=/\bSQLSTATE\s+([0-9A-Z]{5})\b/.exec(message)?.[1] ??
      (message.includes("does not exist")?"dependency_missing":message.includes("already exists")?"object_exists":
       message.includes("permission denied")?"permission_denied":message.includes("connection")?"connection":"failed");
    throw Error("Vérification restauration "+args[0]+" : "+reason+".");
  }
  return result.stdout;
}

function inspectScratch() {
  const format='{{.Id}}|{{.Name}}|{{index .Config.Labels "p6one.demo.target"}}|{{index .Config.Labels "p6one.demo.purpose"}}|{{.Image}}|{{.HostConfig.NetworkMode}}|{{len .HostConfig.PortBindings}}|{{range $key, $value := .HostConfig.Tmpfs}}{{$key}}{{end}}';
  const result=docker(["inspect","--format",format,scratch]);
  if(result.status!==0)return null;
  const [id,...fields]=result.stdout.trim().split("|");
  if(!/^[0-9a-f]{64}$/.test(id)||fields.join("|")!==["/"+scratch,bank,"restore-verification",image,"none","0",dataPath].join("|")){
    throw Error("L’identité du conteneur de restauration est inattendue.");
  }
  return id;
}

function psql(id,database,query){
  return run(["exec",id,"psql","-X","-w","-U","supabase_admin","-d",database,"-qAt","-v","ON_ERROR_STOP=1","-v","VERBOSITY=sqlstate","-c",query]).trim();
}

async function main(mode) {
  if(mode && !["--identity-check","--commerce-schema","--commerce-check","--commerce-v1-schema","--commerce-v1-check","--commerce-finance-check"].includes(mode))throw Error("Mode de restauration inconnu.");
  const existing=inspectScratch();
  if(existing&&run(["inspect","--format","{{.State.Running}}",existing]).trim()!=="false")throw Error("Un essai de restauration est déjà actif.");
  const source=checkedDatabase();
  const guard="SELECT current_database()='p6one_demo360_v25' AND NOT EXISTS(SELECT FROM auth.users) AND NOT EXISTS(SELECT FROM public.organizations)";
  if(psql(source,bank,guard)!=="t")throw Error("La source DEMO doit rester vide d’acteurs et de tenants.");
  const stagedCommerce=psql(source,bank,"SELECT to_regprocedure('public.p6_avv_detail(uuid,uuid)') IS NOT NULL")==="t";
  const dump=run(["exec",source,"pg_dump","-w","-U","supabase_admin","-d",bank,"-Fc"],{encoding:null});
  if(!dump.subarray(0,5).equals(Buffer.from("PGDMP")))throw Error("Archive PostgreSQL inattendue.");
  const file=join(mkdtempSync(join(tmpdir(),bank+"_restored_")),"demo-local.pgcustom");
  writeFileSync(file,dump,{flag:"wx",mode:0o600});
  const sha256=createHash("sha256").update(dump).digest("hex");

  if(existing)run(["start",existing]);
  else run(["run","-d","--pull","never","--name",scratch,"--network","none","--tmpfs",dataPath,
    "--label","p6one.demo.target="+bank,"--label","p6one.demo.purpose=restore-verification","-e","POSTGRES_PASSWORD",image],
    {env:{...process.env,POSTGRES_PASSWORD:randomBytes(40).toString("hex")}});
  const rehearsal=inspectScratch();
  if(!rehearsal)throw Error("Conteneur de restauration non identifiable.");
  try{
    let ready=false;
    for(let attempt=0;attempt<25;attempt++){
      if(docker(["exec",rehearsal,"pg_isready","-h","127.0.0.1","-U","supabase_admin","-d","postgres"]).status===0){ready=true;break;}
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    if(!ready)throw Error("PostgreSQL de restauration indisponible.");
    psql(rehearsal,"postgres","CREATE DATABASE p6one_demo360_v25 TEMPLATE template0");
    run(["exec","-i",rehearsal,"pg_restore","--exit-on-error","--single-transaction","--no-password",
      "-U","supabase_admin","-d",bank],{input:dump,timeout:40000});
    const checks=[
      guard,
      "SELECT count(*)=103 FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p') AND relrowsecurity",
      "SELECT count(*)=8 FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='v' AND 'security_invoker=true'=ANY(reloptions)",
      "SELECT has_schema_privilege('authenticated','public','USAGE') = EXISTS(SELECT FROM pg_policies WHERE policyname='demo_context_read') AND to_regclass('auth.sessions') IS NOT NULL",
      "SELECT count(*)="+(stagedCommerce?377:339)+" AND bool_and(convalidated) FROM pg_constraint WHERE contype='f' AND connamespace IN ('public'::regnamespace,'p6one_delivery'::regnamespace,'p6one_commercial'::regnamespace)",
      "SELECT count(*)=11 FROM pg_policy WHERE polname IN ('demo_audit_select','demo_audit_insert','demo_audit_update')",
      "SELECT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.project_audits'::regclass AND tgname='p6_audit_record_guard' AND tgenabled='O')",
    ];
    const answers=psql(rehearsal,bank,checks.join(";\n")).split(/\r?\n/);
    if(answers.length!==checks.length||answers.some(row=>row!=="t"))throw Error("Contrat du schéma restauré incomplet.");
    const finance=mode==="--commerce-finance-check";
    const full=finance||mode==="--commerce-v1-schema"||mode==="--commerce-v1-check";
    const commerce=finance||mode==="--commerce-check"||mode==="--commerce-v1-check";
    if(stagedCommerce&&!full&&commerce)throw Error("Le paquet V1 est installé. Utilisez --commerce-v1-check.");
    if(!stagedCommerce&&(full||commerce||mode==="--commerce-schema"))run(["exec","-i",rehearsal,"psql","-X","-w","-U","supabase_admin","-d",bank,"-qAt","-v","ON_ERROR_STOP=1"],{input:commerceCoreSql({allowCloneWorkflows:commerce&&!full}),timeout:30000});
    const stagedAccess=psql(rehearsal,bank,"SELECT CASE WHEN to_regprocedure('public.p6_business_read(uuid,text,integer)') IS NULL THEN false ELSE has_function_privilege('authenticated','public.p6_business_read(uuid,text,integer)','EXECUTE') END")==="t";
    if(full&&(!stagedCommerce||(commerce&&!stagedAccess))){
      const sqlResult=docker(["exec","-i",rehearsal,"psql","-X","-w","-U","supabase_admin","-d",bank,"-qAt","-v","ON_ERROR_STOP=1"],{input:stagedCommerce?commerceV1ScopedAccessSql():commerceV1Sql({allowCloneWorkflows:commerce}),timeout:30000});
      if(sqlResult.status!==0)throw Error("SQL Commerce V1 : "+(sqlResult.stderr?.split(/\r?\n/).find(line=>line.startsWith("ERROR:"))??"échec"));
    }
    if(finance)run(["exec","-i",rehearsal,"psql","-X","-w","-U","supabase_admin","-d",bank,"-qAt","-v","ON_ERROR_STOP=1"],{input:financeCloneAccessSql});
    const identity=commerce||mode==="--identity-check"?await checkIdentityClone(rehearsal,{run,psql,commerce,commerceV1:full,finance}):null;
    if(psql(source,bank,guard)!=="t")throw Error("La source DEMO a changé pendant la restauration.");
    console.log(JSON.stringify({bank,restored:true,backup:file,sha256,checks:checks.length,commerceSchema:full?"V1":commerce||mode==="--commerce-schema",identity,tenants:0,users:0,network:"none",storage:"tmpfs"}));
  }finally{
    if(inspectScratch()===rehearsal)run(["stop","--time","5",rehearsal]);
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{await main(process.argv[2]);}
  catch(error){console.error(error.message);process.exitCode=1;}
}
