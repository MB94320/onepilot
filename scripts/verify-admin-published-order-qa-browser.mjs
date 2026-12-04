import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";

const [build,phase]=process.argv.slice(2);
const email="orion-freelance.reader@demo360.example.test";
const org="d3600000-0000-4000-8003-000000000000";
const orderId="7c21acee-5f2f-4ac3-90b7-91d39ab0903b";
assert.equal(origin,"https://demo.p6one.com");
assert.equal(process.argv.length,4);
assert.ok(["active","denied"].includes(phase));

let raw="";
for await(const chunk of process.stdin){
 raw+=chunk;
 if(raw.length>4096)throw Error("Identité synthétique non conforme.");
}
const credential=JSON.parse(raw.replace(/^\uFEFF/,""));
raw="";
assert.equal(credential.ref,"rstazhtzkfftspusooqc");
assert.equal(credential.email,email);
const {chromium}=createRequire(import.meta.url)(process.env.P6ONE_QA_PLAYWRIGHT_PATH??"playwright");
const browser=await chromium.launch({channel:"chrome",headless:true,args:browserArgs});

try{
 const page=await browser.newPage({locale:"fr-FR",viewport:{width:1440,height:940}});
 page.setDefaultTimeout(15000);
 await assertQaBuild(page,build);
 await signInSynthetic(page,email,credential);
 const profile=await page.request.get(origin+"/api/account/profile/read");
 assert.equal(profile.status(),200);
 const actor=await profile.json();
 assert.equal(actor.account?.email,email);
 assert.equal(actor.account?.founder,false);
 assert.equal(actor.security?.aal,"aal2");
 assert.ok(actor.organizations?.some(row=>row.id===org&&row.role==="external"&&row.status==="active"));

 const denied=page.getByText(/Commande indisponible dans votre périmètre|Order unavailable in your scope|Accès refusé|Access denied/).first();
 const line=page.getByRole("cell",{name:"Dossier de livraison",exact:true});
 const scopedPath="/commandes-consultation/"+orderId;
 await page.goto(origin+"/orion-freelance"+scopedPath,{waitUntil:"domcontentloaded"});
 for(let attempt=1;attempt<=2;attempt++){
  if(phase==="active"){
   await line.first().waitFor();
   const headers=await page.getByRole("columnheader").count();
   assert.equal(headers,6);
  }else{
   await denied.waitFor();
   assert.equal(await line.count(),0);
  }
  if(attempt===1)await page.reload({waitUntil:"domcontentloaded"});
 }
 await page.goto(origin+"/orion-freelance/commerce/workflow",{waitUntil:"domcontentloaded"});
 await denied.waitFor();
 await page.goto(origin+"/nexa-conseil"+scopedPath,{waitUntil:"domcontentloaded"});
 await denied.waitFor();
 assert.equal(await line.count(),0);
 await assertQaBuild(page,build);
 console.log("ADM20_QA_PUBLISHED_ORDER",JSON.stringify({
  phase,build,role:"external",aal:"aal2",f5:true,parentCommerceDenied:true,crossTenantDenied:true,
 }));
}finally{
 credential.password=credential.totp="";
 await browser.close();
}
