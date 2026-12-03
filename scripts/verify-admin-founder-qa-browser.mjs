
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute} from "node:path";

const origin="https://p6one-qa.test:8443";
const build=process.argv[2];
assert.match(build??"",/^[A-Za-z0-9_-]+$/,"Pass the exact expected Next.js build ID as the first argument.");
const keepOpen=process.argv[3]==="--keep-open";
assert.ok(process.argv.length===3||(process.argv.length===4&&keepOpen),"Unknown recipe option.");

const require=createRequire(import.meta.url);
const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"P6ONE_QA_PLAYWRIGHT_PATH must point to an absolute, trusted Playwright installation.");
const {chromium}=require(bundle??"playwright");

const browser=await chromium.launch({
  channel:"chrome",
  headless:false,
  args:["--host-resolver-rules=MAP p6one-qa.test 127.0.0.1","--no-proxy-server","--disable-sync"],
});
try{
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  const cataloguePath="/platform/admin/plans";
  await page.goto(origin+cataloguePath,{waitUntil:"domcontentloaded"});
  assert.equal(new URL(page.url()).origin,origin,"The browser must reach the exact private QA origin.");
  const manifestPath="/_next/static/"+build+"/_buildManifest.js";
  const manifest=await page.evaluate(async path=>(await fetch(path,{cache:"no-store"})).status,manifestPath);
  assert.equal(manifest,200,"The private origin is serving a different build.");

  console.log("QA_READY_FOR_LOCAL_SIGN_IN",origin+cataloguePath);
  // The operator enters their credentials and MFA in Chrome and opens the requested page.
  // No storage state, password, cookie, request headers, or session token is collected.
  await page.waitForURL(url=>url.origin===origin&&url.pathname===cataloguePath,{timeout:420000});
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
  if(keepOpen){
    console.log("QA_CHROME_LEFT_OPEN_FOR_OPERATOR");
    await new Promise(resolve=>browser.once("disconnected",resolve));
  }
}finally{
  await browser.close();
}
