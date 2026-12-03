import assert from "node:assert/strict";
import {signInSynthetic} from "./admin-qa-synthetic-browser.mjs";
import {createRequire} from "node:module";
import {isAbsolute} from "node:path";

const origin="https://p6one-qa.test:8443";
const apiOrigin="https://rstazhtzkfftspusooqc.supabase.co";
const projectCode="PRJ-2026-001";
const tenants={
 asteria:{slug:"asteria-industries",id:"d3600000-0000-4000-8001-000000000000",project:"58ed092b-5011-4f7c-ac0d-cef1523cc5a5"},
 nexa:{slug:"nexa-conseil",id:"d3600000-0000-4000-8002-000000000000",project:"7fdf2ecd-818e-498c-89c1-123f42bbd7da"},
 orion:{slug:"orion-freelance",id:"d3600000-0000-4000-8003-000000000000",project:"1d887187-10d6-458d-84d0-f8596567ac32"},
};
const scenarios={
 administrator:{tenant:tenants.orion,actor:"owner",role:"owner",expected:"admin-users",other:tenants.asteria},
 director:{tenant:tenants.asteria,actor:"approver",role:"manager",expected:"denied",other:tenants.nexa},
 lead:{tenant:tenants.nexa,actor:"approver",role:"manager",expected:"denied",other:tenants.asteria},
 contributor:{tenant:tenants.asteria,actor:"writer",role:"member",expected:"visible",other:tenants.nexa},
 "contributor-external":{tenant:tenants.asteria,actor:"writer",role:"external",expected:"denied",other:tenants.nexa},
 external:{tenant:tenants.orion,actor:"reader",role:"external",expected:"denied",other:tenants.asteria},
};

const actorEmail=({tenant,actor})=>tenant.slug+"."+actor+"@demo360.example.test";
const [, ,build,scenarioKey,...flags]=process.argv;
const useVault=flags.includes("--synthetic-vault-stdin");
const verifyInvitationReference=flags.includes("--invitation-reference");
const expectedOverride=flags.find(flag=>flag.startsWith("--expect-"));
if(build==="--list"&&process.argv.length===3){
 for(const [key,definition] of Object.entries(scenarios)){
  console.log(key,actorEmail(definition),definition.role,"project-read="+definition.expected);
 }
 process.exit(0);
}
assert.match(build??"",/^[A-Za-z0-9_-]+$/,"Pass the exact hosted Next.js build ID.");
assert.ok(Object.hasOwn(scenarios,scenarioKey??""),"Choose a supported scenario. Use --list to see the actors.");
assert.ok(flags.length===new Set(flags).size&&flags.every(flag=>["--expect-visible","--expect-denied","--synthetic-vault-stdin","--invitation-reference"].includes(flag))&&flags.filter(flag=>flag.startsWith("--expect-")).length<=1,"Unknown recipe option.");

if(verifyInvitationReference&&!useVault)throw new Error("Synthetic vault input is required to verify the exact account reference.");
const scenario=scenarios[scenarioKey];
const expected=expectedOverride?.slice("--expect-".length)??scenario.expected;
const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"P6ONE_QA_PLAYWRIGHT_PATH must point to a trusted Playwright installation.");
const require=createRequire(import.meta.url);
const {chromium}=require(bundle??"playwright");

async function ownProfile(page,{tenant,role,email}){
 return page.evaluate(async({tenant,role,email})=>{
  const response=await fetch("/api/account/profile/read",{cache:"no-store"});
  if(!response.ok)return {status:response.status};
  const profile=await response.json();
  return {
   status:response.status,
   exactActor:profile.account?.email?.toLowerCase()===email,
   founder:profile.account?.founder,
   exactMembership:Array.isArray(profile.organizations)&&profile.organizations.some(row=>row.id===tenant&&row.role===role&&row.status==="active"),
   aal:profile.security?.aal,
  };
 },{tenant,role,email});
}

async function readSyntheticCredential(email){
 if(process.stdin.isTTY)throw new Error("Synthetic credential input must be piped.");
 const chunks=[];
 let size=0;
 for await(const chunk of process.stdin){
  size+=chunk.length;
  if(size>4096)throw new Error("Invalid synthetic credential input.");
  chunks.push(chunk);
 }
 try{
  const c=JSON.parse(Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/,""));
  if(c.ref!=="rstazhtzkfftspusooqc"||c.email!==email||typeof c.password!=="string"||
     c.password.length<16||typeof c.totp!=="string"||!/^([A-Z2-7]{16,128})=*$/.test(c.totp))throw Error();
  if(verifyInvitationReference&&(typeof c.userId!=="string"||!/^([0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(c.userId)))throw Error();
  return c;
 }catch{throw new Error("Invalid synthetic credential input.");}
}

async function waitForActor(page,expected){
 const deadline=Date.now()+420000;
 let previousStatus="";
 while(Date.now()<deadline){
  const current=new URL(page.url());
  if(current.origin===origin&&current.pathname==="/profile"){
   const profile=await ownProfile(page,expected).catch(()=>null);
   if(profile?.status===200&&profile.exactActor&&profile.founder===false&&profile.exactMembership&&profile.aal==="aal2")return;
   const status=profile?.status===200&&profile.founder?"WRONG_ACCOUNT_FOUNDER":
    profile?.status===200&&profile.exactActor?"CHECK_MEMBERSHIP_OR_MFA":"WAITING_FOR_DEDICATED_ACCOUNT";
   if(status!==previousStatus)console.log("ADM20_SIGN_IN_PENDING",status);
   previousStatus=status;
  }
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
 throw new Error("No matching synthetic account with active AAL2 was observed in the dedicated browser.");
}

function isProjectRead(response,tenant){
 if(response.request().method()!=="GET")return false;
 const url=new URL(response.url());
 return url.origin===apiOrigin&&url.pathname==="/rest/v1/project_projects"&&
  url.searchParams.get("organization_id")==="eq."+tenant.id&&
  url.searchParams.get("id")==="eq."+tenant.project;
}

async function observeProjectReference(page,tenant){
 const expectedPath="/api/organizations/"+encodeURIComponent(tenant.slug)+"/projects/"+tenant.project+"/staffing?view=project-reference";
 const report=await page.evaluate(async path=>{
  const response=await fetch(path,{cache:"no-store"});
  const data=await response.json();
  return {status:response.status,reason:typeof data.error==="string"?data.error:null,project:data.project??null};
 },expectedPath);
 if(report.status===200){
  assert.deepEqual(report.project,{id:tenant.project,organization_id:tenant.id},"Expected exact tenant and project identity.");
  assert.equal(report.reason,null);
  return "PROJECT_REFERENCE_VISIBLE";
 }
 if(report.status===404&&["RESOURCE_TENANT_MISMATCH","RESOURCE_NOT_FOUND"].includes(report.reason)){
  assert.equal(report.project,null,"A denied reference cannot disclose a project.");
  return "PROJECT_REFERENCE_NOT_VISIBLE";
 }
 if(report.status===403&&["GRANT_DENIED","INVALID_ROLE","ROLE_DENIED","EXPLICIT_DENY"].includes(report.reason)){
  assert.equal(report.project,null,"A denied reference cannot disclose a project.");
  return "PROJECT_REFERENCE_DENIED_"+report.reason;
 }
 throw new Error("Project reference could not verify access: HTTP "+report.status+" / "+String(report.reason));
}

async function observeOwnProject(page,tenant,{reload=false}={}){
 const path="/"+tenant.slug+"/projects/"+tenant.project;
 const receipt=page.waitForResponse(response=>isProjectRead(response,tenant),{timeout:25000}).catch(()=>null);
 if(reload)await page.reload({waitUntil:"domcontentloaded"});
 else await page.goto(origin+path,{waitUntil:"domcontentloaded"});
 const location=new URL(page.url());
 assert.equal(location.origin,origin,"The project route left private QA.");
 assert.equal(location.pathname,path,"The project route unexpectedly redirected.");
 const visible=page.getByRole("heading",{name:/^PRJ-2026-001 · /}).first();
 const blocked=page.getByRole("heading",{name:/^(Accès refusé|Access denied)$/}).first();
 const unavailable=page.getByRole("heading",{name:/^(Projet indisponible|Project unavailable)$/}).first();
 await visible.or(blocked).or(unavailable).first().waitFor({timeout:20000});

 if(await blocked.isVisible()){
  const authz=await page.evaluate(async slug=>{
   const response=await fetch("/api/ui-context?reference="+encodeURIComponent(slug),{cache:"no-store"});
   if(!response.ok)return {status:response.status};
   const data=await response.json();
   return {status:response.status,moduleDenied:Array.isArray(data.allowedModules)&&!data.allowedModules.includes("projects")};
  },tenant.slug);
  assert.equal(authz.status,200,"The route denial must be tied to the verified tenant context.");
  return authz.moduleDenied?"MODULE_DENIED":"PROJECT_ROUTE_DENIED";
 }

 const response=await receipt;
 assert.ok(response,"No authenticated, tenant-scoped project read was observed on the application route.");
 assert.equal(response.status(),200,"Project source error, not a proven access result.");
 const payload=await response.json();
 if(await unavailable.isVisible()){
  assert.ok(payload===null||(Array.isArray(payload)&&payload.length===0),"An unavailable form does not establish access denial.");
  return "PROJECT_NOT_VISIBLE";
 }
 const rows=Array.isArray(payload)?payload:[payload];
 assert.equal(rows.length,1,"The project read must return exactly the requested record.");
 assert.ok(rows[0]?.id===tenant.project&&rows[0]?.code===projectCode,"The response does not identify the expected synthetic project.");
 return await page.locator("[data-project-partial-coverage]").isVisible()?"PROJECT_READ_PARTIAL_SOURCES":"PROJECT_READ";
}

const email=actorEmail(scenario);
const credential=useVault?await readSyntheticCredential(email):null;
const browser=await chromium.launch({
 channel:"chrome",headless:useVault,
 args:["--host-resolver-rules=MAP p6one-qa.test 127.0.0.1","--no-proxy-server","--disable-sync"],
});
try{
 const context=await browser.newContext({viewport:{width:1440,height:940}});
 const page=await context.newPage();
 await page.goto(origin+"/profile",{waitUntil:"domcontentloaded"});
 assert.equal(new URL(page.url()).origin,origin,"Use the established private TLS origin.");
 const manifest=await page.evaluate(async path=>(await fetch(path,{cache:"no-store"})).status,"/_next/static/"+build+"/_buildManifest.js");
 assert.equal(manifest,200,"The private origin is serving a different build.");

 if(credential)await signInSynthetic(page,email,credential);
 else console.log("QA_READY_FOR_LOCAL_SIGN_IN",scenarioKey,email,origin+"/profile");
 await waitForActor(page,{tenant:scenario.tenant.id,role:scenario.role,email});
 console.log("ADM20_AUTHENTICATED_ACTOR",{scenario:scenarioKey,role:scenario.role,aal:"aal2"});

 if(verifyInvitationReference){
  await context.grantPermissions(["clipboard-read","clipboard-write"],{origin});
  await page.goto(origin+"/invitation-rattachement",{waitUntil:"domcontentloaded"});
  if(new URL(page.url()).origin!==origin)throw new Error("The invitation route left private QA.");
  await page.getByRole("button",{name:/^(Afficher ma référence|Show my reference)$/}).click();
  if(!await page.getByText(credential.userId,{exact:true}).isVisible()){
   await page.getByRole("button",{name:/^(Copier la référence|Copy reference)$/}).waitFor();
  }
  if(!await page.getByText(credential.userId,{exact:true}).isVisible())throw new Error("The displayed reference is not the selected synthetic account.");
  await page.getByRole("button",{name:/^(Copier la référence|Copy reference)$/}).click();
  await page.getByRole("status").filter({hasText:/Référence copiée|Reference copied/}).waitFor();
  if(!await page.evaluate(async reference=>(await navigator.clipboard.readText())===reference,credential.userId))throw new Error("The copied account reference did not match.");
  console.log("ADM04_QA_OWN_REFERENCE_COPIED",scenarioKey);
 }
 let result;
 let reference=null;
 if(scenarioKey==="administrator"){
  const usersPath="/"+scenario.tenant.slug+"/admin/utilisateurs";
  const users=page.getByRole("heading",{name:/^(Utilisateurs & accès|Users & access)$/}).first();
  await page.goto(origin+usersPath,{waitUntil:"domcontentloaded"});
  assert.equal(page.url(),origin+usersPath,"The delegated organization administration route must open.");
  await users.waitFor({timeout:20000});
  await page.reload({waitUntil:"domcontentloaded"});
  await users.waitFor({timeout:20000});
  result="ORGANIZATION_ADMIN_USERS";
 }else{
  result=await observeOwnProject(page,scenario.tenant);
  reference=await observeProjectReference(page,scenario.tenant);
  const reloaded=await observeOwnProject(page,scenario.tenant,{reload:true});
  assert.equal(reloaded,result,"The exact project read must survive F5.");
  assert.equal(await observeProjectReference(page,scenario.tenant),reference,"The server project reference must survive F5.");
  assert.equal(reference==="PROJECT_REFERENCE_VISIBLE",expected==="visible","The server project reference does not match the scenario.");
  assert.equal(result.startsWith("PROJECT_READ"),expected==="visible","The own-tenant project read does not match the scenario.");
 }
 const foreignStatus=await page.evaluate(async slug=>
  (await fetch("/api/ui-context?reference="+encodeURIComponent(slug),{cache:"no-store"})).status,scenario.other.slug);
 assert.equal(foreignStatus,403,"The actor must be blocked by the cross-tenant context boundary.");
 console.log("ADM20_PROJECT_READ_RECIPE",{scenario:scenarioKey,role:scenario.role,result,reference,f5:true,crossTenant:foreignStatus});
} finally {
 await browser.close();
}
