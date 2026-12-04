
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute} from "node:path";

const privateOrigin="https://p6one-qa.test:8443";
const origin=process.env.P6ONE_QA_BROWSER_ORIGIN??privateOrigin;
assert.ok([privateOrigin,"https://demo.p6one.com"].includes(origin),"Use only the approved DEMO origins.");
const build=process.argv[2];
assert.match(build??"",/^[A-Za-z0-9_-]+$/,"Pass the exact expected Next.js build ID as the first argument.");
const keepOpen=process.argv[3]==="--keep-open";
const pilotLicence=process.argv[3]==="--pilot-licence";
assert.ok(process.argv.length===3||(process.argv.length===4&&(keepOpen||pilotLicence)),"Unknown recipe option.");

const require=createRequire(import.meta.url);
const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"P6ONE_QA_PLAYWRIGHT_PATH must point to an absolute, trusted Playwright installation.");
const {chromium}=require(bundle??"playwright");

const demoCompany="7c6d9571-76da-45e1-a5e4-0ec651404afd";
const demoApi="https://rstazhtzkfftspusooqc.supabase.co";
const demoCompanyPath="/platform/admin/organizations?org_field=reference&org_query="+demoCompany;
async function verifyPilotLicence(page){
  const company=page.getByRole("row").filter({hasText:/QA V1.*Entreprise de recette/i});
  await company.waitFor({timeout:20000});
  await page.reload({waitUntil:"domcontentloaded"});
  await company.waitFor({timeout:20000});
  console.log("QA_COMPANY_REGISTER_FOUND_AFTER_F5",demoCompany);

  const subscriptions=(response)=>{
    const url=new URL(response.url());
    return url.origin===demoApi && url.pathname==="/rest/v1/platform_subscriptions" &&
      response.request().method()==="GET" && url.searchParams.get("select")?.includes("is_current");
  };
  async function readSubscriptions(navigate){
    const navigationStarted=Date.now();
    const response=page.waitForResponse(candidate=>subscriptions(candidate)&&
      candidate.request().timing().startTime>=navigationStarted,{timeout:20000}).then(async candidate=>{
      assert.ok(candidate.ok(),"Could not verify existing DEMO subscriptions.");
      const body=await candidate.json();
      assert.ok(Array.isArray(body),"Unexpected subscription register response.");
      return body;
    });
    const [rows]=await Promise.all([response,navigate()]);
    return rows;
  }
  async function verifyPersistence(subscriptionId,planId,endsAt){
    const rows=await readSubscriptions(()=>page.reload({waitUntil:"domcontentloaded"}));
    const current=rows.filter(row=>row.organization_id===demoCompany&&row.is_current);
    assert.equal(current.length,1,"The fixture must have one current subscription after F5.");
    assert.ok(current.some(row=>row.id===subscriptionId&&row.status==="trialing"&&row.billing_cycle==="manual"&&
      row.source==="manual_admin"&&row.plan_version_id===planId&&Date.parse(row.ends_at)===Date.parse(endsAt)),
      "The pilot licence is missing or changed after F5.");
  }
  const rows=await readSubscriptions(()=>page.goto(origin+"/platform/admin/subscriptions",{waitUntil:"domcontentloaded"}));
  const current=rows.filter(row=>row.organization_id===demoCompany&&row.is_current);
  if(current.length){
    assert.equal(current.length,1,"The fixture has multiple current subscriptions. No changes were made.");
    const [pilot]=current;
    assert.ok(pilot.status==="trialing"&&pilot.billing_cycle==="manual"&&pilot.source==="manual_admin"&&
      Number.isFinite(Date.parse(pilot.ends_at)), "The fixture has an unexpected current contract. No changes were made.");
    await verifyPersistence(pilot.id,pilot.plan_version_id,pilot.ends_at);
    console.log("QA_PILOT_LICENCE_ALREADY_CURRENT_AFTER_F5",pilot.id,pilot.ends_at);
    return;
  }
  assert.ok(rows.every(row=>row.organization_id!==demoCompany),"The fixture has subscription history. No changes were made.");

  await page.getByRole("button",{name:/^Attribuer une licence$|^Assign a licence$/}).click();
  const panel=page.locator("[data-p6-drawer]").filter({has:page.getByRole("heading",{name:/^Attribuer une licence DEMO$|^Assign a DEMO licence$/})});
  await panel.waitFor();
  const organization=panel.locator('select:has(option[value="'+demoCompany+'"])');
  await organization.selectOption(demoCompany);
  const eligiblePlan=panel.locator("select option").filter({hasText:/^Pro · v2 · 10 (sièges|seats)$/});
  const plan=panel.locator("select").filter({has:page.locator("option").filter({hasText:/^Pro · v2 · 10 (sièges|seats)$/})});
  assert.equal(await eligiblePlan.count(),1,"The expected DEMO pilot plan is unavailable.");
  const planId=await eligiblePlan.getAttribute("value");
  assert.ok(planId,"Pro v2 has no plan version.");
  await plan.selectOption(planId);
  await panel.locator('select:has(option[value="trialing"])').selectOption("trialing");
  const expires=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  await panel.getByLabel(/Échéance \(UTC, exclue\)|Expiry date \(UTC, exclusive\)/).fill(expires);
  await panel.getByLabel(/Motif \(12 caractères minimum\)|Reason \(12 characters minimum\)/)
    .fill("P6ONE V10 — recette pilote de la société synthétique");
  assert.equal(await organization.inputValue(),demoCompany);
  const pilotResponse=page.waitForResponse(response=>{
    const url=new URL(response.url());
    return url.origin===demoApi && url.pathname==="/rest/v1/rpc/assign_platform_subscription"
      && response.request().method()==="POST";
  },{timeout:20000});
  await panel.getByRole("button",{name:/^Enregistrer la licence$|^Save licence$/}).click();
  const result=await pilotResponse;
  assert.ok(result.ok(),"DEMO rejected the pilot licence ("+result.status()+").");
  const receipt=await result.json();
  assert.equal(receipt.organization_id,demoCompany);
  assert.equal(receipt.status,"trialing");
  assert.ok(receipt.subscription_id,"DEMO did not return a subscription reference.");
  await panel.waitFor({state:"hidden"});
  await verifyPersistence(receipt.subscription_id,planId,`${expires}T00:00:00Z`);
  console.log("QA_PILOT_LICENCE_PERSISTED",receipt.subscription_id,expires);
}

const browser=await chromium.launch({
  channel:"chrome",
  headless:false,
  args:[...(origin===privateOrigin?["--host-resolver-rules=MAP p6one-qa.test 127.0.0.1","--no-proxy-server"]:[]),"--disable-sync"],
});
try{
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  const cataloguePath=pilotLicence?demoCompanyPath:"/platform/admin/plans";
  await page.goto(origin+cataloguePath,{waitUntil:"domcontentloaded"});
  assert.equal(new URL(page.url()).origin,origin,"The browser must reach the exact approved DEMO origin.");
  const manifestPath="/_next/static/"+build+"/_buildManifest.js";
  const manifest=await page.evaluate(async path=>(await fetch(path,{cache:"no-store"})).status,manifestPath);
  assert.equal(manifest,200,"This DEMO origin is serving a different build.");

  console.log("QA_READY_FOR_LOCAL_SIGN_IN",origin+cataloguePath);
  // The operator enters their credentials and MFA in Chrome and opens the requested page.
  // No storage state, password, cookie, request headers, or session token is collected.
  await page.waitForURL(url=>url.origin===origin&&url.pathname+url.search===cataloguePath,{timeout:420000});
  if(pilotLicence){
    await verifyPilotLicence(page);
  }else{
  const catalogue=page.getByRole("region",{name:/^Catalogue fonctionnel de la plateforme$|^Platform feature catalogue$/});
  const catalogueRow=catalogue.getByRole("row").nth(1);
  await catalogueRow.waitFor({timeout:20000});
  await page.reload({waitUntil:"domcontentloaded"});
  await catalogueRow.waitFor({timeout:20000});
  assert.equal(new URL(page.url()).pathname,cataloguePath);
  console.log("ADM03_CATALOGUE_READ_AND_RELOAD",{rows:await catalogue.getByRole("row").count()-1});

  for(const tenant of ["orion-freelance","nexa-conseil","asteria-industries"]){
    const path="/"+tenant+"/admin/utilisateurs";
    await page.goto(origin+path,{waitUntil:"domcontentloaded"});
    assert.equal(new URL(page.url()).pathname,path,"Tenant administration did not open: "+tenant);
    const table=page.getByRole("table",{name:/^Utilisateurs & accès$|^Users & access$/});
    await table.getByRole("row").nth(1).waitFor({timeout:20000});
    console.log("ADM01_TENANT_REGISTER_READ",tenant,{rows:await table.getByRole("row").count()-1});
  }
  }
  if(keepOpen){
    console.log("QA_CHROME_LEFT_OPEN_FOR_OPERATOR");
    await new Promise(resolve=>browser.once("disconnected",resolve));
  }
}finally{
  await browser.close();
}
