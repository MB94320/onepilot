import assert from "node:assert/strict";
import {assertQaBuild,browserArgs,nexaReaderPasswordInput,nexaReaderSecurityPath,origin,signInSynthetic,submitNexaReaderPassword} from "./admin-qa-synthetic-browser.mjs";
import {awaitNexaStaffingTransition} from "./admin-qa-nexa-staffing-lifecycle.mjs";
import {collectNexaGovernancePreflight,nexaGovernancePreflightObserved,nexaGovernanceTarget} from "./admin-qa-nexa-governance-preflight.mjs";
import {nexaGovernancePath,nexaGovernancePositiveBuild,prepareNexaRetexCommand,verifyNexaRetexReceipt} from "./admin-qa-nexa-governance-positive.mjs";
import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
import {isAbsolute} from "node:path";
import {isDeepStrictEqual} from "node:util";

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
 "staffing-writer":{tenant:tenants.nexa,actor:"writer",role:"member",expected:"visible",other:tenants.orion},
 "staffing-reader":{tenant:tenants.nexa,actor:"reader",role:"external",expected:"denied",other:tenants.orion},
};

const actorEmail=({tenant,actor})=>tenant.slug+"."+actor+"@demo360.example.test";
const [, ,build,scenarioKey,...flags]=process.argv;
const useVault=flags.includes("--synthetic-vault-stdin");
const nexaSecurityHandoff=flags.includes("--nexa-reader-security-handoff");
const nexaStaffingLifecycle=flags.includes("--nexa-reader-staffing-lifecycle");
const verifyInvitationReference=flags.includes("--invitation-reference");
const verifyPlanning=flags.includes("--planning-representations");
const verifyStaffing=flags.includes("--staffing-read-only");
const verifyAdministrativeAudit=flags.includes("--administrative-audit-read-only");
const verifyNexaGovernance=flags.includes("--nexa-governance-preflight");
const measureNexaGovernance=flags.includes("--measure-nexa-governance");
const verifyNexaDocument=flags.includes("--verify-nexa-document");
const nexaRetexPhase=flags.find(flag=>flag.startsWith("--nexa-governance-positive="))?.split("=")[1];
const nexaRetexRevision=flags.find(flag=>flag.startsWith("--nexa-governance-revision="))?.split("=")[1];
const staffingPhase=flags.find(flag=>flag.startsWith("--staffing-phase="))?.slice("--staffing-phase=".length);
const planningProject=flags.find(flag=>flag.startsWith("--planning-project="))?.slice("--planning-project=".length);
const otherProject=flags.find(flag=>flag.startsWith("--other-project="))?.slice("--other-project=".length);
const planningTask=flags.find(flag=>flag.startsWith("--planning-task="))?.slice("--planning-task=".length);
const expectedOverride=flags.find(flag=>flag.startsWith("--expect-"));
if(build==="--list"&&process.argv.length===3){
 for(const [key,definition] of Object.entries(scenarios)){
  console.log(key,actorEmail(definition),definition.role,"project-read="+definition.expected);
 }
 process.exit(0);
}
assert.match(build??"",/^[A-Za-z0-9_-]+$/,"Pass the exact hosted Next.js build ID.");
assert.ok(Object.hasOwn(scenarios,scenarioKey??""),"Choose a supported scenario. Use --list to see the actors.");
const recipeOptions=["--expect-visible","--expect-denied","--synthetic-vault-stdin","--invitation-reference","--planning-representations","--staffing-read-only","--administrative-audit-read-only","--nexa-reader-security-handoff","--nexa-reader-staffing-lifecycle","--nexa-governance-preflight","--measure-nexa-governance","--verify-nexa-document"];
const planningOptions=["--planning-project", "--other-project", "--planning-task"];
const optionNames=flags.map(flag=>flag.split("=",1)[0]);
assert.ok(optionNames.length===new Set(optionNames).size&&flags.every((flag,index)=>recipeOptions.includes(flag)||
 (verifyStaffing&&flag.startsWith("--staffing-phase="))||
 (["--nexa-governance-positive","--nexa-governance-revision"].includes(optionNames[index])&&flag.includes("="))||
 (verifyPlanning&&planningOptions.includes(optionNames[index])&&flag.includes("=")))&&
 flags.filter(flag=>flag.startsWith("--expect-")).length<=1,"Unknown recipe option.");

if(verifyInvitationReference&&!useVault)throw new Error("Synthetic vault input is required to verify the exact account reference.");
const scenario=scenarios[scenarioKey];
const expected=expectedOverride?.slice("--expect-".length)??scenario.expected;
assert.ok(!nexaStaffingLifecycle||nexaSecurityHandoff,"Staffing lifecycle requires the exact NEXA reader handoff.");
if(nexaSecurityHandoff){
 assert.ok(scenarioKey==="staffing-reader"&&verifyStaffing&&staffingPhase==="baseline"&&!useVault&&
  origin==="https://demo.p6one.com"&&/^[a-f0-9]{40}$/.test(build),"NEXA reader handoff is confined to the exact public DEMO baseline.");
 delete process.env.DEBUG;
 delete process.env.PWDEBUG;
}
if(verifyAdministrativeAudit)assert.ok(useVault&&["administrator","director","lead"].includes(scenarioKey)&&
 !verifyStaffing&&!verifyPlanning&&!verifyInvitationReference&&!expectedOverride,"Use only the dedicated synthetic administrative audit actors.");
if(verifyStaffing){
 assert.ok(!verifyPlanning&&!verifyInvitationReference&&!expectedOverride&&!verifyAdministrativeAudit,"Use a dedicated Staffing recipe.");
 if(scenarioKey==="staffing-reader"){
  assert.ok(!useVault&&["baseline","active","revoked"].includes(staffingPhase),
   "NEXA reader requires manual AAL2 sign-in and an explicit baseline, active, or revoked phase.");
 }else assert.ok(useVault&&["staffing-writer","external"].includes(scenarioKey)&&staffingPhase===undefined,
  "Existing Staffing controls require their dedicated synthetic actor and protected credential input.");
}else assert.ok(scenarioKey!=="staffing-reader"&&(scenarioKey!=="staffing-writer"||verifyNexaGovernance||nexaRetexPhase),"Use the dedicated Staffing recipe.");
if(measureNexaGovernance||verifyNexaDocument)assert.ok(verifyNexaGovernance&&scenarioKey==="staffing-writer","Use the exact read-only synthetic governance actor.");
if(verifyNexaGovernance){
 assert.ok(useVault&&["staffing-writer","lead"].includes(scenarioKey)&&flags.length===2+Number(measureNexaGovernance)+Number(verifyNexaDocument)&&
  origin==="https://demo.p6one.com"&&/^[a-f0-9]{40}$/.test(build),"NEXA RETEX preflight requires the two dedicated synthetic actors and the exact public DEMO commit.");
 delete process.env.DEBUG;
 delete process.env.PWDEBUG;
}
if(nexaRetexPhase!==undefined||nexaRetexRevision!==undefined){
 assert.ok(useVault&&flags.length===3&&origin==="https://demo.p6one.com"&&build===nexaGovernancePositiveBuild&&
  ((nexaRetexPhase==="save"&&scenarioKey==="staffing-writer")||(nexaRetexPhase==="approve"&&scenarioKey==="lead"))&&
  /^[1-9][0-9]{0,8}$/.test(nexaRetexRevision??""),"The RETEX positive recipe requires its exact actor, build and draft revision.");
 delete process.env.DEBUG;
 delete process.env.PWDEBUG;
}
if(verifyPlanning){
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 assert.ok(expectedOverride&&scenarioKey!=="administrator"&&!verifyInvitationReference,"Select an actor and an explicit planning expectation.");
 assert.ok(uuid.test(planningProject??"")&&uuid.test(otherProject??"")&&planningProject!==otherProject,"Pass two distinct synthetic project UUIDs.");
 if(expected==="visible")assert.match(planningTask??"",/^[^\p{C}]{1,150}$/u,"Pass the exact title of a dated synthetic task in the project network.");
}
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

async function readCredentialStdin(){
 if(process.stdin.isTTY)throw new Error("Synthetic credential input must be piped.");
 const chunks=[];
 let size=0;
 for await(const chunk of process.stdin){
  size+=chunk.length;
  if(size>4096)throw new Error("Invalid synthetic credential input.");
  chunks.push(chunk);
 }
 return Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/,"");
}

async function readSyntheticCredential(email){
 try{
  const c=JSON.parse(await readCredentialStdin());
  if(c.ref!=="rstazhtzkfftspusooqc"||c.email!==email||typeof c.password!=="string"||
     c.password.length<16||typeof c.totp!=="string"||!/^([A-Z2-7]{16,128})=*$/.test(c.totp))throw Error();
  if(verifyInvitationReference&&(typeof c.userId!=="string"||!/^([0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(c.userId)))throw Error();
  if(verifyAdministrativeAudit&&(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(c.historyTarget??"")||
    (scenarioKey==="administrator"?c.historyTarget===c.userId:c.historyTarget!==c.userId)))throw Error();
  if(nexaRetexPhase){
   const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
   if(!uuid.test(c.userId??"")||(nexaRetexPhase==="approve"&&(!uuid.test(c.editorId??"")||c.editorId===c.userId)))throw Error();
  }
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
   if(profile?.status===200&&profile.exactActor&&profile.founder===false&&profile.exactMembership&&profile.aal==="aal2"&&
      (!nexaSecurityHandoff||current.href===origin+nexaReaderSecurityPath))return;
   if(nexaSecurityHandoff&&profile?.status===200&&profile.exactActor&&profile.founder===false&&profile.exactMembership&&
      profile.aal==="aal1"&&current.href===origin+nexaReaderSecurityPath){
    if(previousStatus!=="SECURITY_HANDOFF")console.log("ADM20_NEXA_READER_SECURITY_HANDOFF",{aal:"aal1",path:nexaReaderSecurityPath});
    previousStatus="SECURITY_HANDOFF";
    await new Promise(resolve=>setTimeout(resolve,1500));
    continue;
   }
   if(nexaSecurityHandoff&&profile?.status===200&&(!profile.exactActor||profile.founder!==false||!profile.exactMembership))
    throw new Error("Unexpected account or membership in the dedicated security browser.");
   const status=profile?.status===200&&profile.founder?"WRONG_ACCOUNT_FOUNDER":
    profile?.status===200&&profile.exactActor?"CHECK_MEMBERSHIP_OR_MFA":"WAITING_FOR_DEDICATED_ACCOUNT";
   if(status!==previousStatus)console.log("ADM20_SIGN_IN_PENDING",status);
   previousStatus=status;
  }else if(nexaSecurityHandoff&&current.href===origin+"/login?next="+encodeURIComponent(nexaReaderSecurityPath)&&
     await page.locator("#login-mfa").isVisible()){
   if(previousStatus!=="MANUAL_MFA")console.log("ADM20_NEXA_READER_MANUAL_MFA",{path:current.pathname});
   previousStatus="MANUAL_MFA";
   await new Promise(resolve=>setTimeout(resolve,1500));
   continue;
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
 assert.equal(location.origin,origin,"The project route left the authorized QA origin.");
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

const planningDenied=/^(Planning access denied|Accès à la planification refusé|Access denied|Accès refusé)$/;
const planningPath=(tenant,projectId,view)=>`/${tenant.slug}/projects/gantt?${new URLSearchParams({access:"wbs",view,projectId})}`;

async function observeScopedPlanning(page,scenario){
 const viewLabels={wbs:/^WBS$/,gantt:/^Gantt$/,critical:/^(Chemin critique|Critical path)$/,alerts:/^(Alertes|Alerts)$/};
 const views=Object.keys(viewLabels);
 const switcher=page.getByRole("group",{name:/^(Vue de planification|Planning view)$/});
 const delegated=page.getByText(/^(Délégation projet en lecture seule|Read-only project delegation)$/);
 const denied=page.getByRole("heading",{name:planningDenied}).first();
 const open=async(tenant,projectId,view)=>{
  const url=origin+planningPath(tenant,projectId,view);
  await page.goto(url,{waitUntil:"domcontentloaded"});
  assert.equal(new URL(page.url()).origin,origin,"Planning left the authorized QA origin.");
 };
 const assertDenied=async()=>{
  await denied.waitFor({timeout:20000});
  assert.equal(await delegated.isVisible(),false,"A denied route rendered project data.");
 };
 await open(scenario.tenant,planningProject,"wbs");
 let alertCount=null;
 if(expected==="visible"){
  await delegated.waitFor({timeout:20000});
  const title=page.getByRole("heading",{name:/^(Planification|Planning) · /}).first();
  const projectHeading=await title.innerText();
  const taskTitle=planningTask.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const chartTask=new RegExp(` · ${taskTitle}$`);
  const verifyWbs=async()=>{
   await switcher.getByRole("button",{name:viewLabels.wbs}).and(page.locator('[aria-pressed="true"]')).waitFor({timeout:20000});
   const expand=page.getByRole("button",{name:/^(Développer|Expand) WBS /});
   if(await expand.isVisible())await expand.click();
   await page.locator("[data-wbs-task]").getByText(planningTask,{exact:true}).first().waitFor({timeout:20000});
  };
  await verifyWbs();
  await page.reload({waitUntil:"domcontentloaded"});
  await verifyWbs();
  for(const view of views.slice(1)){
   const selector=switcher.getByRole("button",{name:viewLabels[view]});
   await selector.click();
   await page.waitForURL(url=>url.origin===origin&&url.searchParams.get("view")===view&&url.searchParams.get("projectId")===planningProject);
   const verifyContent=async()=>{
    await selector.and(page.locator('[aria-pressed="true"]')).waitFor({timeout:20000});
    assert.equal(await title.innerText(),projectHeading,"Switching views changed the exact project.");
    if(view==="gantt")await page.getByRole("button",{name:chartTask}).first().waitFor({timeout:20000});
    else if(view==="critical"){
     await page.getByRole("button",{name:/^(Afficher le chemin critique|Show critical path)$/}).click();
     const board=page.locator("[data-p6-pert]");
     try{
      await board.getByRole("button",{name:chartTask}).first().waitFor({timeout:5000});
     }catch(error){
      console.error("ADM20_CRITICAL_DIAGNOSTIC",{
       board:await board.count(),
       alerts:await page.getByRole("alert").allTextContents(),
       summary:(await board.allTextContents()).map(text=>text.slice(0,800)),
       taskButtons:await board.getByRole("button").allTextContents(),
      });
      throw error;
     }
    }else{
     await page.getByRole("heading",{name:/^(Alertes de planification|Planning alerts)$/}).waitFor({timeout:20000});
     const summary=page.getByText(/^(Points nécessitant une action|Items requiring action)$/,{exact:true});
     const count=(await summary.locator("..").locator("dd").innerText()).trim();
     assert.match(count,/^\d+$/,"The planning alert count must be displayed for the authorized project.");
     if(alertCount===null)alertCount=Number(count);
     else assert.equal(Number(count),alertCount,"The displayed alert count changed after reloading the same project.");
    }
   };
   await verifyContent();
   await page.reload({waitUntil:"domcontentloaded"});
   await verifyContent();
  }
  await switcher.getByRole("button",{name:viewLabels.wbs}).click();
  await page.waitForURL(url=>url.searchParams.get("view")==="wbs"&&url.searchParams.get("projectId")===planningProject);
  await verifyWbs();
 }else {
  await assertDenied();
  await page.reload({waitUntil:"domcontentloaded"});
  await assertDenied();
  for(const view of views.slice(1)){
   await open(scenario.tenant,planningProject,view);
   await assertDenied();
  }
 }
 for(const view of views){
  await open(scenario.tenant,otherProject,view);
  await assertDenied();
 }
 await open(scenario.other,scenario.other.project,"alerts");
 await assertDenied();
 await assertQaBuild(page,build);
 console.log("ADM20_PLANNING_REPRESENTATIONS",{scenario:scenarioKey,expected,project:planningProject,views,f5:true,alertCount,otherProjectDenied:true,foreignTenantDenied:true});
}

const nexaProject="0678dde3-ffd2-4134-b06c-e4d64391151d";
const staffingFrom="2027-03-01",staffingTo="2027-03-05";
const capacityPath=(organization,id)=>`/api/organizations/${organization}/projects/${id}/staffing?view=capacity-totals&from=${staffingFrom}&to=${staffingTo}`;

async function readStaffingCapacity(page,path){
 return page.evaluate(async path=>{
  const response=await fetch(path,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  const body=await response.json();
  return {status:response.status,cache:response.headers.get("cache-control"),keys:Object.keys(body).sort(),
   periodStart:body.periodStart,periodEnd:body.periodEnd,netHours:body.netHours,assignedHours:body.assignedHours,
   undercoverageHours:body.undercoverageHours,error:body.error,scope:body.scope};
 },path);
}

async function observeStaffing(page,scenario,phase=staffingPhase){
 const standard=scenarioKey==="staffing-writer";
 const nexaReader=scenarioKey==="staffing-reader";
 const scoped=nexaReader&&phase==="active";
 const project=standard||nexaReader?nexaProject:tenants.orion.project;
 const {slug}=scenario.tenant;
 const from=staffingFrom,to=staffingTo;
 const responseUrls=new Set([slug,scenario.tenant.id].map(organization=>origin+capacityPath(organization,project)));
 const pagePath=standard
  ? `/${slug}/projects/${project}/ressources?resource_summary=staffing&capacity_from=${from}&capacity_to=${to}`
  : `/${slug}/projects/staffing/${project}?from=${from}&to=${to}`;
 const captures=[];
 const tablePath=pagePath.replace('?from=', '?view=table&from=');
 for(const reload of [false,true]){
  const capacity=page.waitForResponse(response=>response.request().method()==="GET"&&responseUrls.has(response.url()),{timeout:20000});
  const [,observed]=await Promise.all([
   reload?page.reload({waitUntil:"domcontentloaded",timeout:20000}):page.goto(origin+pagePath,{waitUntil:"domcontentloaded",timeout:20000}),
   capacity,
  ]);
  console.log("ADM_STAFFING_CAPACITY_HTTP",{scenario:scenarioKey,reload,status:observed.status()});
  assert.equal(page.url(),origin+(scoped&&reload?tablePath:pagePath));
  const {status,cache,keys,periodStart,periodEnd,netHours,assignedHours,undercoverageHours,error,scope}=
   await readStaffingCapacity(page,capacityPath(slug,project));
  assert.equal(observed.status(),status);
  assert.match(cache??"",/private.*no-store/);
  if(standard){
   assert.equal(status,200);
   assert.deepEqual(keys,["absenceHours","assignedHours","availableHours","contractualHours","netHours","periodEnd","periodStart","status","undercoverageHours"]);
   assert.deepEqual([periodStart,periodEnd,netHours,assignedHours,undercoverageHours],[from,to,24,8,8]);
   await page.getByText(/^(Capacité Staffing sur la période|Staffing capacity for the period)$/).first().waitFor({timeout:15000});
   for(const [label,hours] of [
    [/^(Capacité nette|Net capacity)$/,24],
    [/^(Charge affectée|Assigned workload)$/,8],
    [/^(Besoin non couvert|Unfilled demand)$/,8],
   ]){
    await page.locator("dl > div").filter({has:page.locator("dt").filter({hasText:label})})
     .locator("dd").filter({hasText:new RegExp(`^${hours}\\s*h$`)}).first().waitFor({timeout:15000});
   }
   captures.push({status,netHours,assignedHours,undercoverageHours});
  }else if(scoped){
   assert.equal(status,200);
   assert.deepEqual(keys,["assignedHours","periodEnd","periodStart","scope","status","undercoverageHours"]);
   assert.deepEqual([scope,periodStart,periodEnd,assignedHours,undercoverageHours],["project_staffing",from,to,8,8]);
   for(const label of [/^(Charge affectée|Assigned workload)$/,/^(Besoin non couvert|Unfilled demand)$/]){
    await page.getByText(label,{exact:true}).first().waitFor({timeout:15000});
   }
   assert.equal(await page.getByText(/^(Capacité nette|Net capacity|Compétences requises|Required skills)$/, {exact:true}).count(),0);
   assert.equal(await page.evaluate(async reference=>{
    const r=await fetch("/api/ui-context?reference="+encodeURIComponent(reference),{cache:"no-store"});
    if(!r.ok)return null;
    const body=await r.json();
    return Array.isArray(body.allowedModules)?body.allowedModules.includes("resources"):null;
   },slug),false,"The limited view cannot depend on the tenant HR module.");
   if(!reload){
    await page.getByRole("button",{name:/^(Tableau|Table)$/}).click();
    await page.waitForURL(origin+tablePath,{timeout:10000});
   }
   const table=page.getByRole("table",{name:/^Staffing du projet$|^Project staffing$/});
   await table.waitFor({timeout:15000});
   const rows=table.getByRole("row");
   assert.equal(await rows.count(),3);
   for(const [measure,hours] of [[/^(Charge affectée|Assigned workload)$/,8],[/^(Besoin non couvert|Unfilled demand)$/,8]]){
    const row=rows.filter({has:page.getByRole("cell",{name:measure,exact:true})});
    assert.equal(await row.getByRole("cell",{name:String(hours),exact:true}).count(),1);
   }
   captures.push({status,scope,assignedHours,undercoverageHours,representation:reload?"table-after-f5":"cards-to-table"});
  }else{
   assert.deepEqual([status,error,keys],[403,"RESOURCE_READ_DENIED",["error"]]);
   await page.getByText(/^(Accès restreint|Access restricted)$/).first().waitFor({timeout:15000});
   captures.push({status,metrics:false});
  }
 }
 const foreign=standard||nexaReader?capacityPath(tenants.orion.slug,tenants.orion.project):capacityPath(tenants.nexa.slug,nexaProject);
 const outside=await page.evaluate(async path=>{
  const response=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(10000)});
  const body=await response.json();
  return {status:response.status,keys:Object.keys(body).sort()};
 },foreign);
 assert.equal(outside.status,403);
 assert.ok(outside.keys.every(key=>["error","message"].includes(key)));
 const governance=standard?null:await page.evaluate(async path=>{
  const response=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(10000)});
  const body=await response.json();
  return {status:response.status,people:Array.isArray(body.people)?body.people.length:null};
 },`/api/organizations/${slug}/projects/${project}/governance`);
 if(governance)assert.ok(governance.status===200&&governance.people===0||
  [403,404].includes(governance.status)&&governance.people===null,"The external governance path must not expose named people.");
 await assertQaBuild(page,build);
 console.log("ADM_STAFFING_READ_ONLY",{build,scenario:scenarioKey,phase,project,from,to,initial:captures[0],afterF5:captures[1],outside:outside.status,governance});
}

async function observeNexaStaffingLifecycle(page,scenario,identity){
 await page.context().route("**/*",route=>["GET","HEAD","OPTIONS"].includes(route.request().method())?route.continue():route.abort());
 const verifySession=async()=>{
  const proof=await ownProfile(page,identity);
  assert.ok(proof.status===200&&proof.exactActor&&proof.founder===false&&proof.exactMembership&&proof.aal==="aal2",
   "The same NEXA reader AAL2 session is required for every Staffing phase.");
 };
 await observeStaffing(page,scenario,"baseline");
 await verifySession();
 const read=()=>readStaffingCapacity(page,capacityPath(scenario.tenant.slug,nexaProject));
 for(const [phase,expected] of [["active","allowed"],["revoked","denied"]]){
  console.log("ADM_STAFFING_AWAITING_EXTERNAL_TRANSITION",{phase,project:nexaProject,timeoutSeconds:480});
  await awaitNexaStaffingTransition(read,expected);
  await verifySession();
  await observeStaffing(page,scenario,phase);
  await verifySession();
 }
 console.log("ADM_STAFFING_LIFECYCLE_READ_ONLY",{build,project:nexaProject,phases:["baseline","active","revoked"],aal:"aal2",browserWriteRequests:0});
}

async function observeAdministrativeAudit(page,scenario,target){
 const history=(tenant)=>`/api/organizations/${tenant.slug}/admin/membership-history?user=${target}`;
 const denied=async path=>{
  const receipt=await page.evaluate(async path=>{
   const response=await fetch(path,{cache:"no-store"});
   const body=await response.json();
   return {status:response.status,reason:body.error,hasData:Boolean(body.rows||body.organization_id||body.user_id||body.contract)};
  },path);
  assert.equal(receipt.status,403);
  assert.equal(receipt.hasData,false);
  return receipt.status;
 };

 let rows=null;
 if(scenarioKey==="administrator"){
  const path=`/${scenario.tenant.slug}/admin/utilisateurs?admin_user=${target}`;
  await page.goto(origin+path,{waitUntil:"domcontentloaded"});
  const readAudit=async()=>{
   const open=page.getByRole("button",{name:/^(Charger le journal|Load audit log)$/});
   await open.waitFor({timeout:20000});
   const receipt=page.waitForResponse(response=>response.request().method()==="GET"&&response.url()===origin+history(scenario.tenant));
   await open.click();
   const response=await receipt;
   assert.equal(response.status(),200);
   assert.equal(response.headers()["cache-control"],"private, no-store");
   const body=await response.json();
   assert.equal(body.organization_id,scenario.tenant.id);
   assert.equal(body.user_id,target);
   assert.ok(body.rows.length>0&&body.rows.length<=20);
   for(const event of body.rows)assert.deepEqual(Object.keys(event).sort(),["action","id","occurredAt"]);
   const actions=body.rows.map(row=>row.action);
   assert.ok(actions.includes("admin.suspend_membership")&&actions.includes("admin.reactivate_membership"));
   for(const label of [/^(Suspension d’une appartenance|Membership suspended)$/,/^(Réactivation d’une appartenance|Membership reactivated)$/]){
    await page.getByText(label,{exact:true}).first().waitFor({timeout:10000});
   }
   return body.rows.map(({id,action})=>({id,action}));
  };
  rows=await readAudit();
  await page.reload({waitUntil:"domcontentloaded"});
  assert.equal(new URL(page.url()).href,origin+path);
  assert.deepEqual(await readAudit(),rows);
 }else{
  await denied(history(scenario.tenant));
  await page.reload({waitUntil:"domcontentloaded"});
  await denied(history(scenario.tenant));
 }
 const crossTenant=await denied(history(scenario.other));
 const platform=await denied(`/api/platform/admin/organization-contract?organization=${scenario.tenant.id}`);
 await assertQaBuild(page,build);
 console.log("ADM19_ADMINISTRATIVE_AUDIT",JSON.stringify({
  scenario:scenarioKey,role:scenario.role,aal:"aal2",build,ownTenant:rows?200:403,rows:rows??[],f5:true,crossTenant,platform,
 }));
}

async function observeNexaRetexPositive(page,identity,credential){
 let permitted=null;
 await page.context().route("**/*",route=>{
  const request=route.request();
  if(["GET","HEAD","OPTIONS"].includes(request.method()))return route.continue();
  if(!permitted||request.method()!=="POST"||request.url()!==origin+nexaGovernancePath)return route.abort();
  try{if(!isDeepStrictEqual(request.postDataJSON(),permitted))return route.abort();}
  catch{return route.abort();}
  permitted=null;
  return route.continue();
 });
 const session=async()=>{
  const result=await ownProfile(page,identity);
  assert.ok(result.status===200&&result.exactActor&&result.founder===false&&result.exactMembership&&result.aal==="aal2",
   "The exact NEXA AAL2 actor must hold the expected active tenant membership.");
 };
 async function exchange(command=null){
  return page.evaluate(async({path,command})=>{
   const response=await fetch(path,{method:command?"POST":"GET",cache:"no-store",redirect:"error",credentials:"same-origin",
    ...(command?{headers:{"Content-Type":"application/json"},body:JSON.stringify(command)}:{}),signal:AbortSignal.timeout(15000)});
   const reply=await response.json().catch(()=>null);
   const error=typeof reply?.error==="string"&&/^[A-Z_]{1,60}$/.test(reply.error)?reply.error:null;
   if(!response.ok||!(/private.*no-store/.test(response.headers.get("cache-control")??"")))return {status:response.status,error};
   return {status:response.status,value:command?{ok:reply?.ok,id:reply?.result?.id}:reply};
  },{path:nexaGovernancePath,command});
 }
 await session();
 const before=await exchange();
 assert.ok(before.status===200&&before.value,`The approved NEXA project read was unavailable (HTTP ${before.status} / ${before.error??"UNKNOWN"}).`);
 const plan=prepareNexaRetexCommand(before.value,{phase:nexaRetexPhase,revision:Number(nexaRetexRevision),requestId:randomUUID(),editorId:credential.editorId});
 await assertQaBuild(page,build);
 console.log("ADM20_NEXA_RETEX_BEFORE",JSON.stringify({build,phase:nexaRetexPhase,project:nexaGovernanceTarget.project,retex:nexaGovernanceTarget.retex,
  status:plan.record.status,revision:plan.record.revision,requestId:plan.command.requestId,canWrite:before.value.canWrite,canApprove:before.value.canApprove,aal:"aal2"}));
 permitted=plan.command;
 const written=await exchange(plan.command).finally(()=>{permitted=null;});
 assert.ok(written.status===200&&written.value?.ok===true&&written.value.id===nexaGovernanceTarget.retex,
  `The exact RETEX command was not confirmed (HTTP ${written.status} / ${written.error??"UNKNOWN"}). No retry was sent.`);
 await page.reload({waitUntil:"domcontentloaded"});
 await session();
 const after=await exchange();
 assert.ok(after.status===200&&after.value,"The exact stored RETEX could not be re-read after F5.");
 const receipt=verifyNexaRetexReceipt(after.value,plan,credential.userId);
 await assertQaBuild(page,build);
 console.log("ADM20_NEXA_RETEX_AFTER",JSON.stringify({build,role:identity.role,phase:nexaRetexPhase,aal:"aal2",f5:true,...receipt}));
}

const email=actorEmail(scenario);
const credential=useVault?await readSyntheticCredential(email):null;
let nexaPassword=nexaSecurityHandoff?nexaReaderPasswordInput(await readCredentialStdin()):null;
const browser=await chromium.launch({
 channel:"chrome",headless:useVault,
 args:browserArgs,
});
try{
 const context=await browser.newContext({viewport:{width:1440,height:940},...(nexaSecurityHandoff||verifyNexaGovernance||nexaRetexPhase?{serviceWorkers:"block"}:{})});
 const page=await context.newPage();
 const start=nexaSecurityHandoff?"/login?next="+encodeURIComponent(nexaReaderSecurityPath):"/profile";
 await page.goto(origin+start,{waitUntil:"domcontentloaded"});
 assert.equal(new URL(page.url()).origin,origin,"Use the established authorized TLS origin.");
 await assertQaBuild(page,build);

 if(nexaSecurityHandoff){
  try{await submitNexaReaderPassword(page,nexaPassword);}finally{nexaPassword=null;}
 }else if(credential)await signInSynthetic(page,email,credential);
 else console.log("QA_READY_FOR_LOCAL_SIGN_IN",scenarioKey,email,origin+"/profile");
 const identity={tenant:scenario.tenant.id,role:scenario.role,email};
 await waitForActor(page,identity);
 console.log("ADM20_AUTHENTICATED_ACTOR",{scenario:scenarioKey,role:scenario.role,aal:"aal2"});

 if(nexaRetexPhase){
  await observeNexaRetexPositive(page,identity,credential);
 }else if(verifyNexaGovernance){
  await context.route("**/*",route=>["GET","HEAD","OPTIONS"].includes(route.request().method())?route.continue():route.abort());
  const result=await page.evaluate(collectNexaGovernancePreflight,nexaGovernanceTarget);
  await assertQaBuild(page,build);
  console.log("ADM20_NEXA_GOVERNANCE_PREFLIGHT",JSON.stringify({build,actor:scenario.actor,role:scenario.role,aal:"aal2",...nexaGovernanceTarget,...result}));
  assert.ok(nexaGovernancePreflightObserved(result,scenario.actor),"NEXA‑004 Governance capability could not be verified.");
  if(measureNexaGovernance){
   const api=await page.evaluate(async({organization,project})=>{
    async function measure(path){
     const ms=[];
     for(let iteration=0;iteration<20;iteration++){
      const started=performance.now();
      const response=await fetch(path,{method:"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw new Error("Performance observation requires HTTP 200.");
      await response.arrayBuffer();
      ms.push(performance.now()-started);
     }
     ms.sort((a,b)=>a-b);
     return {samples:ms.length,median:Math.round((ms[9]+ms[10])/2),p95:Math.round(ms[18])};
    }
    const profile=await measure("/api/account/profile/read");
    const governance=await measure(`/api/organizations/${organization}/projects/${project}/governance`);
    return {profile,governance};
   },nexaGovernanceTarget);
   const cockpitUrl=origin+`/${scenario.tenant.slug}/projects/${nexaGovernanceTarget.project}`;
   const cockpitReadySamplesMs=[];
   for(let iteration=0;iteration<5;iteration++){
    const started=performance.now();
    await (iteration===0?page.goto(cockpitUrl,{waitUntil:"domcontentloaded"}):page.reload({waitUntil:"domcontentloaded"}));
    await page.getByText("Version validée, sans GO implicite",{exact:true}).waitFor({timeout:15000});
    cockpitReadySamplesMs.push(Math.round(performance.now()-started));
   }
   const cockpitReadyMs=[...cockpitReadySamplesMs].sort((a,b)=>a-b)[2];
   await assertQaBuild(page,build);
   console.log("ADM_V105_HOSTED_TIMING",JSON.stringify({
    build,aal:"aal2",actor:scenario.actor,project:nexaGovernanceTarget.project,
    conditions:"Chrome headless, desktop workstation, sequential authenticated reads, cache disabled for API",
    apiMilliseconds:api,cockpitReadyMs,cockpitReadySamplesMs,
   }));
  }
  if(verifyNexaDocument){
   const projectUrl=origin+`/${scenario.tenant.slug}/projects/${nexaGovernanceTarget.project}`;
   const dialog=page.locator("[data-p6-drawer]").filter({has:page.getByRole("heading",{name:"RETEX — retour d’expérience",exact:true})});
   const validated=dialog.getByText("Validé",{exact:true});
   const exactUrl=projectUrl+"?"+new URLSearchParams({governance_version:nexaGovernanceTarget.retex});
   await page.goto(exactUrl,{waitUntil:"domcontentloaded"});
   await validated.waitFor({timeout:15000});
   await page.reload({waitUntil:"domcontentloaded"});
   await validated.waitFor({timeout:15000});
   assert.equal(page.url(),exactUrl);
   await page.goto(projectUrl+"?"+new URLSearchParams({governance_version:nexaGovernanceTarget.project}),{waitUntil:"domcontentloaded"});
   await page.getByText(/Version indisponible dans ce projet\.|Version unavailable in this project\./).waitFor({timeout:15000});
   assert.equal(await dialog.count(),0);
   await assertQaBuild(page,build);
   console.log("ADM_V105_HOSTED_DOCUMENT",JSON.stringify({
    build,aal:"aal2",project:nexaGovernanceTarget.project,retex:nexaGovernanceTarget.retex,reloadVerified:true,unrelatedReferenceDenied:true,
   }));
  }
 }else if(verifyAdministrativeAudit){
  await observeAdministrativeAudit(page,scenario,credential.historyTarget.toLowerCase());
 }else if(nexaStaffingLifecycle){
  await observeNexaStaffingLifecycle(page,scenario,identity);
 }else if(verifyStaffing){
  await observeStaffing(page,scenario);
 }else if(verifyPlanning){
  await observeScopedPlanning(page,scenario);
 }else{
 if(verifyInvitationReference){
  await context.grantPermissions(["clipboard-read","clipboard-write"],{origin});
  await page.goto(origin+"/invitation-rattachement",{waitUntil:"domcontentloaded"});
  if(new URL(page.url()).origin!==origin)throw new Error("The invitation route left the authorized QA origin.");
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
 }
} finally {
 await browser.close();
}
