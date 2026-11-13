import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const target = "p6one_demo360_v25";
const database = target + "_db";
const service = target + "_rest";
const databaseImage = "sha256:e09e93a61ed1560caf4be79c9eb29401875bea74b12aec4657cb08bf34ea3a13";
const restImage = "sha256:54000f24847d01a2c2302e0041cf0618b875c57fb48507d743cfa9aaa50bf43c";
const internalPort = 56732;

function docker(args, input, env) {
  return spawnSync("docker", ["--host","npipe:////./pipe/dockerDesktopLinuxEngine",...args], {
    input,env:env ? {...process.env,...env} : undefined,encoding:"utf8",windowsHide:true,timeout:15000,maxBuffer:256000,
  });
}

const inspection = '{{.Id}}|{{.Name}}|{{index .Config.Labels "p6one.demo.target"}}|{{.Image}}|{{.State.Running}}|{{.HostConfig.NetworkMode}}|{{len .HostConfig.PortBindings}}|{{len .Mounts}}';

export function checkedDatabase() {
  const result = docker(["inspect","--format",inspection,database]);
  const [id,...identity] = result.stdout.trim().split("|");
  if (result.status !== 0 || !/^[0-9a-f]{64}$/.test(id) || identity.join("|") !==
      ["/"+database,target,databaseImage,"true","none","0","1"].join("|")) {
    throw Error("Le conteneur de la base DEMO ne correspond pas à la cible isolée.");
  }
  const mount = docker(["inspect","--format",'{{range .Mounts}}{{.Name}}:{{.Destination}}{{end}}',id]);
  if (mount.status !== 0 || mount.stdout.trim() !== target+"_pgdata:/var/lib/postgresql/data") {
    throw Error("Volume de la base DEMO inattendu.");
  }
  return id;
}

export function checkRestIdentity(dbId, serviceName = service) {
  const result = docker(["inspect","--format",inspection,serviceName]);
  if (result.status !== 0) return false;
  const [, ...identity] = result.stdout.trim().split("|");
  if (identity.join("|") !== ["/"+serviceName,target,restImage,"true","container:"+dbId,"0","0"].join("|")) {
    throw Error("Le service REST existant ne correspond pas au service DEMO isolé.");
  }
  return true;
}

function startRest(dbId, serviceName = service, port = internalPort, admin = 56733, jwks) {
  const result = docker(["run","-d","--pull","never","--name",serviceName,"--label","p6one.demo.target="+target,
    "--network","container:"+dbId,
    "-e","PGRST_DB_URI=postgresql://authenticator@127.0.0.1:5432/"+target,
    "-e","PGRST_DB_SCHEMAS=public","-e","PGRST_DB_ANON_ROLE=anon","-e","PGRST_OPENAPI_MODE=disabled",
    "-e","PGRST_SERVER_HOST=127.0.0.1","-e","PGRST_SERVER_PORT="+port,
    "-e","PGRST_ADMIN_SERVER_HOST=127.0.0.1","-e","PGRST_ADMIN_SERVER_PORT="+admin,
    "-e","PGRST_LOG_LEVEL=crit",...(jwks?["-e","PGRST_JWT_SECRET","-e","PGRST_JWT_AUD=authenticated"]:[]),restImage],undefined,jwks?{PGRST_JWT_SECRET:jwks}:undefined);
  if (result.status !== 0 || !checkRestIdentity(dbId,serviceName)) throw Error("Démarrage REST isolé impossible.");
}

function status(dbId, port, path, headers = []) {
  const result = docker(["exec",dbId,"curl","--silent","--max-time","3","--output","/dev/null",
    "--write-out","%{http_code}",...headers,"http://127.0.0.1:"+port+path]);
  return result.status===0 ? Number(result.stdout.trim()) : 0;
}

function authPublicKeys(dbId) {
  const result=docker(["exec",dbId,"curl","--silent","--fail","--max-time","3","http://127.0.0.1:56731/.well-known/jwks.json"]);
  const {keys}=result.status===0?JSON.parse(result.stdout):{};
  if (!Array.isArray(keys)||keys.length!==1) throw Error("Clé publique Auth locale indisponible.");
  const [{d,kty,crv,alg,x,y,kid,use}]=keys;
  if(d||kty!=="EC"||crv!=="P-256"||alg!=="ES256"||use!=="sig"||!x||!y||!kid) throw Error("Clé publique Auth locale inattendue.");
  return JSON.stringify({keys:[{kty,crv,alg,x,y,kid,use,key_ops:["verify"]}]});
}

async function main(mode) {
  if (!["--start-and-check","--check","--jwks-start-and-check","--jwks-check"].includes(mode)) throw Error("Mode REST DEMO attendu.");
  const dbId = checkedDatabase();
  const verifySignatures = mode.startsWith("--jwks-");
  const serviceName = verifySignatures ? service+"_jwks" : service;
  const port = verifySignatures ? 56734 : internalPort;
  const admin = verifySignatures ? 56735 : 56733;
  if (!checkRestIdentity(dbId,serviceName)) {
    if (!mode.endsWith("start-and-check")) throw Error("Service REST DEMO absent.");
    startRest(dbId,serviceName,port,admin,verifySignatures?authPublicKeys(dbId):undefined);
  }
  let ready = false;
  for (let retry=0;retry<12;retry++){
    if (status(dbId,admin,"/ready")===200){ready=true;break;}
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  if (!ready) throw Error("REST DEMO ne confirme pas sa connexion à la base locale.");
  const anonymous = {
    organizations:status(dbId,port,"/organizations?select=id"),
    audits:status(dbId,port,"/project_audits?select=id"),
    auditRefresh:status(dbId,port,"/rpc/refresh_project_audit_score"),
  };
  if (Object.values(anonymous).some(code=>![401,403,404].includes(code))) {
    throw Error("REST DEMO a répondu de manière inattendue à un accès anonyme.");
  }
  const invalidBearer = verifySignatures ? status(dbId,port,"/organizations?select=id",["--header","Authorization: Bearer invalid"]) : null;
  if (verifySignatures && invalidBearer!==401) throw Error("REST a accepté un bearer invalide.");
  console.log(JSON.stringify({target,rest:"READY_IN_DB_NAMESPACE",publishedPorts:0,anonymous,invalidBearer,verifier:verifySignatures?"LOCAL_AUTH_PUBLIC_JWKS":"NONE"}));
}

if (process.argv[1]===fileURLToPath(import.meta.url)){
  try{await main(process.argv[2]);}
  catch(error){console.error(error.message);process.exitCode=1;}
}
