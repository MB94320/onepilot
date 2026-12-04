
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";

const [build,phase,id]=process.argv.slice(2);
const email="orion-freelance.reader@demo360.example.test";
const org="d3600000-0000-4000-8003-000000000000";
const tenant="orion-freelance";
assert.equal(origin,"https://demo.p6one.com");
assert.ok(["active","denied"].includes(phase));
if(phase==="active")assert.match(id??"",/^[a-f0-9-]{36}$/);
let raw="";
for await(const chunk of process.stdin){raw+=chunk;if(raw.length>4096)throw Error("Invalid synthetic authentication fixture.");}
const credential=JSON.parse(raw.replace(/^\uFEFF/,""));
raw="";
assert.equal(credential.ref,"rstazhtzkfftspusooqc");
assert.equal(credential.email,email);
const {chromium}=createRequire(import.meta.url)(process.env.P6ONE_QA_PLAYWRIGHT_PATH??"playwright");
const browser=await chromium.launch({channel:"chrome",headless:true,args:browserArgs});
try{
 const page=await browser.newPage({locale:"fr-FR",viewport:{width:1440,height:940}});
 await assertQaBuild(page,build);
 await signInSynthetic(page,email,credential);
 const profile=await page.request.get(origin+"/api/account/profile/read");
 const actor=await profile.json();
 assert.equal(actor.account?.email,email);
 assert.equal(actor.security?.aal,"aal2");
 assert.equal(actor.organizations?.find(o=>o.id===org)?.role,"external");
 const path="/pilotage/acces-partage";
 const base=origin+"/api/organizations/";
 await page.goto(origin+"/"+tenant+path,{waitUntil:"domcontentloaded"});
 for(let attempt=1;attempt<=2;attempt++){
  const [registry,dashboard,reports,foreign]=await Promise.all([
   page.request.get(base+tenant+"/pilotage/access-registry"),
   page.request.get(base+tenant+"/pilotage/authority?scope=dashboard&action=read"),
   page.request.get(base+tenant+"/pilotage/authority?scope=reports&action=read"),
   page.request.get(base+"nexa-conseil/pilotage/access-registry"),
  ]);
  assert.equal(registry.status(),phase==="active"?200:403);
  assert.equal(dashboard.status(),403);
  assert.equal(reports.status(),403);
  assert.equal(foreign.status(),403);
  const admin = await page.request.get(base+tenant+"/admin/delegations?recipient=206336aa-ad97-4f15-ba3e-0de7cd64ab13");
  assert.equal(admin.status(),403);
  assert.ok(!Object.hasOwn(await admin.json(),"options"));
  if(phase==="active"){
   const data=await registry.json();
   assert.equal(data.organizationId,org);
   assert.equal(data.scope,"own_pilotage_access");
   assert.equal(data.delegated,true);
   assert.deepEqual(data.identities,{});
   assert.deepEqual(data.rows.map(row=>row.id),[id]);
   assert.ok(data.rows.every(row=>!row.employee_id&&!row.external_name&&!row.external_email&&!row.justification&&!row.can_share));
   await page.getByRole("heading",{name:/^Accès (?:et|&) partage$|^Access & sharing$/i}).first().waitFor({timeout:10000});
   await page.getByRole("table").first().waitFor({timeout:10000});
  }
  console.log("QA_PILOTAGE_SUBMODULE",{attempt,phase,registry:registry.status(),dashboard:dashboard.status(),reports:reports.status(),foreign:foreign.status(),selfAdministration:admin.status()});
  if(attempt===1)await page.reload({waitUntil:"domcontentloaded"});
 }
 await assertQaBuild(page,build);
}finally{
 credential.password=credential.totp="";
 await browser.close();
}
