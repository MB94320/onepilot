import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";

const tenants={
 "d3600000-0000-4000-8001-000000000000":"asteria-industries",
 "d3600000-0000-4000-8002-000000000000":"nexa-conseil",
 "d3600000-0000-4000-8003-000000000000":"orion-freelance",
 "7c6d9571-76da-45e1-a5e4-0ec651404afd":"qa-v1-entreprise-20261203",
 "00e10f10-2241-4876-98e9-13e0256151e9":"atelier-constellation-v105",
};
const profiles={
 admin:{role:"admin",page:"admin/utilisateurs",section:"admin"},
 dg:{role:"executive_director",page:"pilotage",section:"pilotage"},
 daf:{role:"finance_director",page:"finance",section:"finance"},
};

export function adm19Scenario([build,profile,tenant,foreign,email,...extra]){
 if(!/^[a-zA-Z0-9_-]+$/.test(build??"")||!Object.hasOwn(profiles,profile??"")||
  !Object.hasOwn(tenants,tenant??"")||!Object.hasOwn(tenants,foreign??"")||tenant===foreign||extra.length||
  !/^[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z][a-z0-9-]*@demo360\.example\.test$/.test(email??"")){
  throw Error("Usage: node verify-admin-adm19-positive-qa-browser.mjs <build> <admin|dg|daf> <tenant UUID> <foreign tenant UUID> <synthetic email>");
 }
 return {build,profile,tenant,foreign,email,slug:tenants[tenant],...profiles[profile]};
}

export function assertAdm19RecipeAvailable(scenario){
 // The two navigation personas share legacy "direction". A selected persona is
 // no evidence of a distinct, persisted business role in the canonical catalogue.
 if(!Object.hasOwn(profiles,scenario.profile)||scenario.role!==profiles[scenario.profile].role){
  throw Error(`ADM19_AUTHORITY_UNAVAILABLE: ${scenario.profile} requires its exact canonical business role.`);
 }
}

export function assertAdm19Profile(self){
 assert.equal(self?.status,200,"The authenticated self-profile is unavailable.");
 assert.equal(self.exactActor,true,"The signed-in account does not match the requested synthetic account.");
 assert.equal(self.founder,false,"A Founder session cannot prove a client role.");
 assert.equal(self.aal,"aal2","The browser session must reach AAL2.");
 assert.equal(self.exactMembership,true,"The actor must already have the exact active tenant membership.");
 assert.equal(self.foreignMembership,false,"Choose a foreign tenant the actor cannot already access.");
}

export function assertAdm19Authority(context,authority,foreign,scenario){
 assertAdm19RecipeAvailable(scenario);
 assert.equal(context?.status,200,"The exact tenant's UI context is unavailable.");
 assert.equal(context.exactTenant,true,"The canonical context did not identify the expected tenant.");
 assert.equal(context.isFounder,false,"The expected authority is tenant-only.");
 if(scenario.section==="admin")assert.equal(context.canAdmin,true,"Tenant ADMIN is required for the user register.");
 else{
  assert.equal(context.canReadModule,true,"The canonical module decision denied this business role.");
  assert.deepEqual(authority,{status:200,canRead:true},"The requested business surface did not confirm READ.");
 }
 assert.equal(foreign,403,"The same authority request must deny the selected foreign tenant.");
}

async function observeIdentity(page,scenario){
 return page.evaluate(async({email,tenant,foreign,role})=>{
  const response=await fetch("/api/account/profile/read",{cache:"no-store"});
  if(!response.ok)return {status:response.status};
  const profile=await response.json();
  return {status:response.status,exactActor:profile.account?.email?.toLowerCase()===email,founder:profile.account?.founder,aal:profile.security?.aal,
   exactMembership:profile.organizations?.some(row=>row.id===tenant&&row.role===role&&row.status==="active"),
   foreignMembership:profile.organizations?.some(row=>row.id===foreign&&row.status==="active")};
 },scenario);
}

function authorityPath(tenant,section){
 return section==="admin"?`/api/ui-context?reference=${tenant}`:
  `/api/organizations/${tenant}/${section}/authority?scope=${section==="pilotage"?"dashboard":"overview"}&action=read`;
}

async function observeAuthority(page,scenario){
 const result=await page.evaluate(async({tenant,section,ownPath,foreignPath})=>{
  async function get(path){
   const response=await fetch(path,{cache:"no-store",redirect:"error"});
   return {status:response.status,body:response.ok?await response.json():null};
  }
  const context=await get(`/api/ui-context?reference=${tenant}`);
  const authority=section==="admin"?null:await get(ownPath);
  const foreign=await get(foreignPath);
  return {context:{status:context.status,exactTenant:context.body?.tenants?.some(row=>row.id===tenant),
   isFounder:context.body?.isFounder,canAdmin:context.body?.canAdmin,canReadModule:context.body?.allowedModules?.includes(section)},
   authority:authority&&{status:authority.status,canRead:authority.body?.canRead},foreign:foreign.status};
 },{...scenario,ownPath:authorityPath(scenario.tenant,scenario.section),foreignPath:authorityPath(scenario.foreign,scenario.section)});
 assertAdm19Authority(result.context,result.authority,result.foreign,scenario);
}

export function adm19VaultCredential(input,email){
 try{
  const c=JSON.parse(input.replace(/^\uFEFF/,""));
  if(c?.ref==="rstazhtzkfftspusooqc"&&c.email===email&&typeof c.password==="string"&&
     c.password.length>=16&&c.password.length<=1024&&!/\p{Cc}/u.test(c.password)&&
     typeof c.totp==="string"&&/^[A-Z2-7]{16,128}=*$/.test(c.totp))return c;
 }catch{}
 throw new Error("Invalid ADM-19 synthetic credential input.");
}

async function readVaultCredential(email){
 if(process.stdin.isTTY)throw new Error("Synthetic ADM-19 credential input must be piped.");
 const chunks=[];
 let size=0;
 for await(const chunk of process.stdin){
  size+=chunk.length;
  if(size>4096)throw new Error("Invalid ADM-19 synthetic credential input.");
  chunks.push(chunk);
 }
 return adm19VaultCredential(Buffer.concat(chunks).toString("utf8"),email);
}

async function run(scenario,credential){
 const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
 if(bundle)assert.ok(isAbsolute(bundle),"Pass a trusted absolute Playwright path.");
 const {chromium}=createRequire(import.meta.url)(bundle??"playwright");
 const browser=await chromium.launch({channel:"chrome",headless:Boolean(credential),args:browserArgs});
 try{
  // A new context starts without Founder cookies, session state or simulation preferences.
  const context=await browser.newContext({serviceWorkers:"block"});
  const page=await context.newPage();
  await page.goto(`${origin}/login?next=%2Fprofile`,{waitUntil:"domcontentloaded"});
  await assertQaBuild(page,scenario.build);
  if(credential)await signInSynthetic(page,scenario.email,credential,{alreadyAtLogin:true});
  else console.log("ADM19_WAITING_FOR_SYNTHETIC_AAL2",{profile:scenario.profile,tenant:scenario.tenant});
  await page.waitForURL(url=>url.origin===origin&&url.pathname==="/profile",{timeout:420000});
  await context.route("**/*",route=>
   ["GET","HEAD","OPTIONS"].includes(route.request().method())?route.continue():route.abort());
  assertAdm19Profile(await observeIdentity(page,scenario));
  const path=`/${scenario.slug}/${scenario.page}`;
  await page.goto(origin+path,{waitUntil:"domcontentloaded"});
  for(const reload of [false,true]){
   if(reload)await page.reload({waitUntil:"domcontentloaded"});
   assert.equal(new URL(page.url()).origin,origin);
   assert.equal(new URL(page.url()).pathname,path);
   assertAdm19Profile(await observeIdentity(page,scenario));
   await observeAuthority(page,scenario);
   if(scenario.section==="admin")await page.locator(`[data-admin-scope="tenant"][data-admin-tenant="${scenario.tenant}"]`).getByRole("table").waitFor();
   if(scenario.section==="pilotage")await page.getByText(/^(Portefeuille visible|Visible portfolio)$/).first().waitFor();
   if(scenario.section==="finance")await page.locator("[data-finance-metrics]").waitFor();
  }
  console.log("ADM19_POSITIVE_ROLE",{profile:scenario.profile,role:scenario.role,tenant:scenario.tenant,build:scenario.build,
   aal:"aal2",f5:true,surface:scenario.section,crossTenant:403});
 }finally{await browser.close();}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 const useVault=args.at(-1)==="--synthetic-vault-stdin";
 if(useVault)args.pop();
 const scenario=adm19Scenario(args);
 assertAdm19RecipeAvailable(scenario);
 if(useVault&&(origin!=="https://demo.p6one.com"||!/^[a-f0-9]{40}$/.test(scenario.build)))
  throw new Error("The vault ADM-19 recipe requires the exact public DEMO release.");
 const credential=useVault?await readVaultCredential(scenario.email):null;
 try{await run(scenario,credential);}
 finally{if(credential)credential.password=credential.totp="";}
}
