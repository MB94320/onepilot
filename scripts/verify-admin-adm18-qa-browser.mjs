import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";

const [build,tenant,mode]=process.argv.slice(2);
const actor="orion-freelance.owner@demo360.example.test";
assert.equal(origin,"https://demo.p6one.com");
assert.match(tenant,/^qa-v1-licence-v102-20261204$/);
assert.ok(["projects-only","quality-bundle","none"].includes(mode));
let raw="";
for await(const chunk of process.stdin){raw+=chunk;if(raw.length>4096)throw Error("Invalid synthetic authentication fixture.");}
const credential=JSON.parse(raw.replace(/^\uFEFF/,""));
raw="";
assert.equal(credential.ref,"rstazhtzkfftspusooqc");
assert.equal(credential.email,actor);
const {chromium}=createRequire(import.meta.url)(process.env.P6ONE_QA_PLAYWRIGHT_PATH??"playwright");
const browser=await chromium.launch({channel:"chrome",headless:true,args:browserArgs});
try{
 const page=await browser.newPage({locale:"fr-FR"});
 await assertQaBuild(page,build);
 await signInSynthetic(page,actor,credential);
 const base=origin+"/api/organizations/"+tenant;
 const object="0a000000-0000-4000-8000-000000000240";
 for(let pass=0;pass<2;pass++){
  const [projects,audits,finance]=await Promise.all([
   page.request.get(base+"/projects/delivery-baselines?project="+object,{maxRedirects:0}),
   page.request.get(base+"/quality/audits?view=registry",{maxRedirects:0}),
   page.request.get(base+"/finance/authority?scope=cash&action=read",{maxRedirects:0}),
  ]);
  console.log("QA_LICENCE_MODULE_BOUNDARY",{attempt:pass+1,mode,projects:projects.status(),audits:audits.status(),finance:finance.status()});
  assert.equal(projects.status(),mode==="projects-only"?200:403);
  assert.equal(audits.status(),mode==="quality-bundle"?200:403);
  assert.equal(finance.status(),403);
  if(pass===0)await page.reload({waitUntil:"domcontentloaded"});
 }
 await assertQaBuild(page,build);
}finally{
 credential.password=credential.totp="";
 await browser.close();
}
