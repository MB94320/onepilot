import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {startDemoGateway,demoApiOrigin as apiOrigin} from "./p6one-demo360-gateway.mjs";
import {fileURLToPath} from "node:url";

const frontend = "http://127.0.0.1:3004";

function isPublicKey(value) {
  if (typeof value !== "string") return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  try { return JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8")).role === "anon"; }
  catch { return false; }
}

export function demoNextEnvironment(parent) {
  const key = parent.P6ONE_DEMO_PUBLIC_KEY;
  if (!isPublicKey(key)) throw new Error("Clé publique du banc DEMO absente ou non reconnue.");
  return {
    ...parent,
    P6ONE_DEMO_LOCAL:"1",
    NEXT_PUBLIC_P6ONE_DEMO_ORIGIN:apiOrigin,
    NEXT_PUBLIC_SUPABASE_URL:apiOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:key,
    SUPABASE_SERVICE_ROLE_KEY:"",
    P6ONE_QA_AUTH_ADMIN_TOKEN:"",
  };
}

async function checkApi(key) {
  const call=(path,headers={})=>fetch(apiOrigin+path,{headers:{apikey:key,...headers},redirect:"error",signal:AbortSignal.timeout(5000)});
  const [auth,anonymous,foreignOrigin,admin]=await Promise.all([
    call("/auth/v1/health"),
    call("/rest/v1/organizations?select=id&limit=1"),
    call("/auth/v1/health",{origin:"http://localhost:3000"}),
    call("/auth/v1/admin/users"),
  ]);
  for(const result of [auth,anonymous,foreignOrigin,admin]) await result.body?.cancel();
  if(!auth.ok||![401,403,404].includes(anonymous.status)||foreignOrigin.status!==403||admin.status!==404){
    throw Error("La passerelle DEMO n’a pas passé son contrôle de lecture et d’isolation.");
  }
}

async function main(mode) {
  if(mode!=="--check"&&mode!=="--start")throw new Error("Précisez --check ou --start.");
  const key="sb_publishable_"+randomBytes(24).toString("base64url");
  const env=demoNextEnvironment({...process.env,P6ONE_DEMO_PUBLIC_KEY:key});
  const server=await startDemoGateway(key);
  try{await checkApi(key);}catch(error){server.close();throw error;}
  if(mode==="--check"){
    server.close();
    console.log("Passerelle DEMO vérifiée sur "+apiOrigin+". Frontend prévu sur "+frontend);
    return;
  }
  const root=fileURLToPath(new URL("../",import.meta.url));
  const next=fileURLToPath(new URL("../node_modules/next/dist/bin/next",import.meta.url));
  const child=spawn(process.execPath,[next,"dev","--hostname","127.0.0.1","--port","3004"],{cwd:root,env,stdio:"inherit",windowsHide:true});
  child.once("error",()=>{server.close();console.error("Démarrage Next DEMO impossible.");process.exitCode=1;});
  child.once("exit",code=>{server.close();process.exitCode=code??1;});
  process.once("SIGINT",()=>{server.close();child.kill();});
  process.once("SIGTERM",()=>{server.close();child.kill();});
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{await main(process.argv[2]);}
  catch(error){console.error(error.message);process.exitCode=1;}
}
