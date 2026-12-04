import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute,join} from "node:path";
import {assertQaBuild,browserArgs,origin} from "./admin-qa-synthetic-browser.mjs";

const build=process.argv[2];
assert.ok(process.argv.length===3&&/^[A-Za-z0-9_-]+$/.test(build??""),"Pass the exact DEMO release.");
if(origin==="https://demo.p6one.com")assert.match(build,/^[a-f0-9]{40}$/,"Use the full Git SHA for public DEMO.");
const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"The Playwright path must be absolute.");
const {chromium}=createRequire(import.meta.url)(bundle??"playwright");

// Use only the governed synthetic company used by the Founder recipe.
const demoCompany="7c6d9571-76da-45e1-a5e4-0ec651404afd";
const organizationLinkPath="/platform/admin/organizations?org_field=name&org_query=NEXA&admin_organization="+demoCompany;

async function verifyOrganizationLink(page){
 const drawer=page.locator("[data-p6-drawer]").filter({has:page.getByRole("heading",{name:/^Fiche de l’organisation$|^Organization details$/})});
 const filteredRow=page.getByRole("row").filter({hasText:/NEXA CONSEIL/i});
 async function verifyDrawer(){
  await drawer.waitFor({timeout:20000});
  await drawer.getByText(demoCompany,{exact:true}).waitFor({timeout:10000});
  assert.equal(await page.getByRole("row").filter({hasText:/QA V1.*Entreprise de recette/i}).count(),0);
 }
 await verifyDrawer();
 await page.reload({waitUntil:"domcontentloaded"});
 await verifyDrawer();
 const desktop=await drawer.boundingBox();
 assert.ok(desktop&&desktop.x>=0&&desktop.x+desktop.width<=1440,"The detail overflows the desktop viewport");
 const evidence=process.env.P6ONE_QA_BROWSER_EVIDENCE_DIR;
 if(evidence){
  assert.ok(isAbsolute(evidence),"The evidence directory must be absolute.");
  await drawer.screenshot({path:join(evidence,"adm22-organization-deep-link-desktop.png")});
 }
 await page.setViewportSize({width:390,height:844});
 await verifyDrawer();
 const mobile=await drawer.boundingBox();
 assert.ok(mobile&&mobile.x>=0&&mobile.x+mobile.width<=390,"The detail overflows the mobile viewport");
 if(evidence)await drawer.screenshot({path:join(evidence,"adm22-organization-deep-link-mobile.png")});
 await drawer.getByRole("button",{name:/^Revenir au registre$|^Back to the register$/}).click();
 await drawer.waitFor({state:"hidden",timeout:10000});
 await page.waitForURL(url=>!url.searchParams.has("admin_organization"),{timeout:10000});
 await filteredRow.waitFor({timeout:10000});
 assert.equal(await page.getByRole("row").filter({hasText:/QA V1.*Entreprise de recette/i}).count(),0);
 const search=new URL(page.url()).searchParams;
 assert.equal(search.get("org_field"),"name");
 assert.equal(search.get("org_query"),"NEXA");
 assert.equal(search.get("admin_organization"),null);
 console.log("ADM22_ORGANIZATION_DEEP_LINK_READ_ONLY",{
  release:build,reopenedAfterReload:true,filterPreserved:true,desktopWidth:desktop.width,mobileWidth:mobile.width,
 });
}

const browser=await chromium.launch({channel:"chrome",headless:false,args:browserArgs});
try{
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 await page.goto(origin+organizationLinkPath,{waitUntil:"domcontentloaded"});
 assert.equal(new URL(page.url()).origin,origin);
 await assertQaBuild(page,build);
 console.log("QA_READY_FOR_LOCAL_SIGN_IN",origin+organizationLinkPath);
 // Let the operator complete any required authentication in Chrome. Keep credentials and session state in the browser.
 await page.waitForURL(url=>url.origin===origin&&url.pathname+url.search===organizationLinkPath,{timeout:420000});
 await assertQaBuild(page,build);
 await verifyOrganizationLink(page);
}finally{
 await browser.close();
}
