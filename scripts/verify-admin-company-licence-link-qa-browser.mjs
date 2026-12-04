import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute} from "node:path";
import {assertQaBuild,browserArgs,origin} from "./admin-qa-synthetic-browser.mjs";

const expectedBuild=process.argv[2];
const company=process.argv[3];
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
assert.match(expectedBuild??"",/^[A-Za-z0-9_-]+$/,"Expected QA build is required.");
assert.match(company??"",idPattern,"Pass the exact authorized synthetic company UUID.");
const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"Playwright must be an absolute trusted installation path.");
const {chromium}=createRequire(import.meta.url)(bundle??"playwright");
const browser=await chromium.launch({channel:"chrome",headless:false,args:browserArgs});

try{
 const page=await browser.newPage({viewport:{width:1440,height:940},serviceWorkers:"block"});
 const companyPath=`/platform/admin/organizations?${new URLSearchParams({org_field:"reference",org_query:company,admin_organization:company})}`;
 await page.goto(origin+companyPath,{waitUntil:"domcontentloaded"});
 console.log("QA_READY_FOR_LOCAL_SIGN_IN",origin+companyPath);
 // The operator completes sign-in in this fresh Chrome. No auth material is collected.
 const link=page.getByRole("link",{name:/^Gérer la licence de cette organisation$|^Manage this organization’s licence$/});
 await link.waitFor({timeout:420000});
 await assertQaBuild(page,expectedBuild);
 const targetPath=`/platform/admin/subscriptions?${new URLSearchParams({admin_licence_org:company})}`;
 assert.equal(await link.getAttribute("href"),targetPath);
 await link.click();
 await page.waitForURL(origin+targetPath);
 for(const reload of [false,true]){
  if(reload)await page.reload({waitUntil:"domcontentloaded"});
  assert.equal(page.url(),origin+targetPath);
  await page.getByRole("button",{name:/^Attribuer une licence$|^Assign a licence$/}).click();
  const drawer=page.locator("[data-p6-drawer]").filter({has:page.getByRole("heading",{name:/^Attribuer une licence DEMO$|^Assign a DEMO licence$/})});
  const select=drawer.getByLabel(/^(Organisation|Organization)$/);
  assert.equal(await select.inputValue(),company);
  assert.equal(await select.isDisabled(),true);
  assert.deepEqual(await select.locator("option").evaluateAll(options=>options.map(option=>option.value)),[company]);
  await drawer.getByRole("button",{name:/^(Annuler|Cancel)$/}).click();
  await drawer.waitFor({state:"hidden"});
 }
 await page.goto(origin+targetPath+`&admin_licence_org=${company}`,{waitUntil:"domcontentloaded"});
 await page.getByText(/^Référence d’organisation invalide$|^Invalid organization reference$/).waitFor();
 assert.equal(await page.getByRole("button",{name:/^Attribuer une licence$|^Assign a licence$/}).isDisabled(),true);
 console.log("ADM02_QA_LICENCE_TARGET_BEFORE_AND_AFTER_F5",{company,expectedBuild,duplicateReferenceDenied:true,lifecycleMutation:false});
}finally{
 await browser.close();
}
