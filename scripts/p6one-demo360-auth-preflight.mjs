import {createHash, generateKeyPairSync, randomBytes, randomUUID} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {checkedDatabase} from "./p6one-demo360-rest-preflight.mjs";

const bank = "p6one_demo360_v25";
const service = bank + "_auth";
const image = "sha256:b252efb680be37d4a8bf77c210cf0439c19b63a4b51929233a65dd101d25bdab";
const origin = "http://127.0.0.1:56731";

function docker(args,{input,env,encoding="utf8"} = {}) {
  return spawnSync("docker",["--host","npipe:////./pipe/dockerDesktopLinuxEngine",...args],{
    input,env:env ? {...process.env,...env} : undefined,encoding,windowsHide:true,timeout:20000,maxBuffer:12_000_000,
  });
}

export function authState(dbId) {
  const fields = '{{.Name}}|{{index .Config.Labels "p6one.demo.target"}}|{{.Image}}|{{.State.Running}}|{{.HostConfig.NetworkMode}}|{{len .HostConfig.PortBindings}}|{{len .Mounts}}';
  const info = docker(["inspect","--format",fields,service]);
  if (info.status!==0) return "missing";
  const [name,label,actualImage,running,network,ports,mounts]=info.stdout.trim().split("|");
  if (name!=="/"+service||label!==bank||actualImage!==image||network!=="container:"+dbId||ports!=="0"||mounts!=="0") {
    throw Error("Identité du service Auth DEMO inattendue.");
  }
  return running==="true" ? "running" : "stopped";
}

function databaseCounts(dbId) {
  const result = docker(["exec",dbId,"psql","-X","-w","-U","supabase_admin","-d",bank,"-At","-v","ON_ERROR_STOP=1","-c",
    "SELECT json_build_object('users',(SELECT count(*) FROM auth.users),'organizations',(SELECT count(*) FROM public.organizations),'migrations',(SELECT count(*) FROM auth.schema_migrations),'sessions',to_regclass('auth.sessions') IS NOT NULL,'identities',to_regclass('auth.identities') IS NOT NULL,'mfa',to_regclass('auth.mfa_factors') IS NOT NULL);"]);
  if (result.status!==0) throw Error("Lecture du schéma Auth DEMO impossible.");
  const counts = JSON.parse(result.stdout);
  if (counts.users!==0 || counts.organizations!==0) throw Error("Le banc Auth DEMO doit être vide pour ce contrôle.");
  return counts;
}

function backupEmptyBank(dbId) {
  const dump = docker(["exec",dbId,"pg_dump","-w","-U","supabase_admin","-d",bank,"-Fc"],{encoding:null});
  if (dump.status!==0 || !dump.stdout.subarray(0,5).equals(Buffer.from("PGDMP"))) {
    throw Error("Sauvegarde préalable du banc DEMO impossible.");
  }
  const catalogue = docker(["exec","-i",dbId,"pg_restore","--list"],{input:dump.stdout});
  if (catalogue.status!==0 || !/TABLE DATA auth users\b/.test(catalogue.stdout) || !/TABLE DATA public project_audits\b/.test(catalogue.stdout)) {
    throw Error("Catalogue de restauration DEMO incomplet.");
  }
  const archive=join(mkdtempSync(join(tmpdir(),bank+"_backup_")),"before-local-auth.pgcustom");
  writeFileSync(archive,dump.stdout,{flag:"wx",mode:0o600});
  return {archive,sha256:createHash("sha256").update(dump.stdout).digest("hex")};
}

function startAuth(dbId) {
  const key = generateKeyPairSync("ec",{namedCurve:"P-256"}).privateKey.export({format:"jwk"});
  const kid = randomUUID();
  const env = {
    GOTRUE_API_HOST:"127.0.0.1",
    GOTRUE_API_PORT:"56731",
    API_EXTERNAL_URL:"http://127.0.0.1:56730/auth/v1",
    GOTRUE_SITE_URL:"http://127.0.0.1:3004",
    GOTRUE_URI_ALLOW_LIST:"http://127.0.0.1:3004/auth/callback",
    GOTRUE_DB_DRIVER:"postgres",
    GOTRUE_DB_NAMESPACE:"auth",
    GOTRUE_DB_DATABASE_URL:"postgres://supabase_auth_admin@127.0.0.1:5432/"+bank+"?search_path=auth",
    GOTRUE_DISABLE_SIGNUP:"true",
    GOTRUE_EXTERNAL_EMAIL_ENABLED:"true",
    GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED:"false",
    GOTRUE_JWT_SECRET:randomBytes(48).toString("hex"),
    GOTRUE_JWT_KEYS:JSON.stringify([{...key,kid,alg:"ES256",use:"sig",key_ops:["sign"]}]),
    GOTRUE_JWT_KEY_ID:kid,
    GOTRUE_JWT_AUD:"authenticated",
    GOTRUE_JWT_DEFAULT_GROUP_NAME:"authenticated",
    GOTRUE_JWT_EXP:"3600",
    GOTRUE_MFA_TOTP_ENROLL_ENABLED:"true",
    GOTRUE_MFA_TOTP_VERIFY_ENABLED:"true",
    GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED:"true",
    GOTRUE_LOG_LEVEL:"error",
  };
  const result = docker(["run","-d","--pull","never","--name",service,"--label","p6one.demo.target="+bank,
    "--network","container:"+dbId,...Object.keys(env).flatMap(name=>["-e",name]),image],{env});
  if (result.status!==0) throw Error("Création du service Auth local impossible.");
}

function authRequest(dbId,path,options=[]) {
  return docker(["exec",dbId,"curl","--silent","--max-time","3",...options,origin+path]);
}

function failureCategory() {
  const logs = docker(["logs","--tail","30",service]);
  const raw = logs.stdout+"\n"+logs.stderr;
  const state = /\bSQLSTATE\s+([0-9A-Z]{5})\b/.exec(raw)?.[1];
  if (state) return "SQLSTATE "+state;
  if (/migration/i.test(raw)) return "migration Auth";
  if (/key|jwt/i.test(raw)) return "configuration de la signature";
  return "service indisponible";
}

async function main(mode) {
  if (!["--start-and-check","--retry-signing-preflight","--check"].includes(mode)) throw Error("Mode Auth DEMO attendu.");
  const dbId=checkedDatabase();
  let state=authState(dbId);
  if (mode==="--retry-signing-preflight") {
    const logs=docker(["logs","--tail","15",service]);
    const counts=databaseCounts(dbId);
    if (state!=="stopped"||counts.migrations!==7||!(logs.stdout+logs.stderr).includes("no signing key found")) {
      throw Error("Le premier essai Auth ne correspond pas au diagnostic de signature.");
    }
    const renamed=docker(["rename",service,service+"_preflight_failed"]);
    if (renamed.status!==0) throw Error("Le conteneur d’essai arrêté ne peut pas être conservé sous son nom d’archive.");
    startAuth(dbId);
    state=authState(dbId);
  }
  if (state==="missing" && mode==="--start-and-check") {
    databaseCounts(dbId);
    const backup=backupEmptyBank(dbId);
    console.log(JSON.stringify({target:bank,backup}));
    startAuth(dbId);
    state=authState(dbId);
  }
  if (state==="missing") throw Error("Service Auth DEMO absent.");
  let ready=false;
  for(let retry=0;retry<15 && state==="running";retry++){
    const health=authRequest(dbId,"/health",["--output","/dev/null","--write-out","%{http_code}"]);
    if (health.status===0 && health.stdout.trim()==="200"){ready=true;break;}
    await new Promise(resolve=>setTimeout(resolve,500));
    state=authState(dbId);
  }
  if (!ready) throw Error("Auth DEMO indisponible : "+failureCategory()+".");
  const jwks=authRequest(dbId,"/.well-known/jwks.json",["--fail"]);
  const keys=jwks.status===0 ? JSON.parse(jwks.stdout).keys : null;
  if (!Array.isArray(keys)||keys.length!==1||keys[0].alg!=="ES256"||keys[0].d||!keys[0].kid) {
    throw Error("Clé publique Auth DEMO non conforme.");
  }
  const settings=authRequest(dbId,"/settings",["--fail"]);
  if (settings.status!==0||JSON.parse(settings.stdout).disable_signup!==true) {
    throw Error("Les inscriptions publiques ne sont pas confirmées fermées.");
  }
  const counts=databaseCounts(dbId);
  if (!counts.sessions||!counts.identities||!counts.mfa) throw Error("Schéma Auth incomplet après démarrage.");
  console.log(JSON.stringify({target:bank,auth:"READY_IN_DB_NAMESPACE",publishedPorts:0,jwks:"PUBLIC_ES256",signup:"DISABLED",...counts}));
}

if (process.argv[1]===fileURLToPath(import.meta.url)){
  try{await main(process.argv[2]);}
  catch(error){console.error(error.message);process.exitCode=1;}
}
