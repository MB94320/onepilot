import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";

const [build,phase]=process.argv.slice(2);
const email="orion-freelance.reader@demo360.example.test";
const orgId="d3600000-0000-4000-8003-000000000000";
const tenant="/orion-freelance";
const clientId="f259d5e3-c778-467f-99a2-e248147c1ede";
const otherId="d8145ab7-9b9f-4fe9-8a63-604ede8c8dce";
const legalName="Client synthétique ORI";
assert.equal(origin,"https://demo.p6one.com");
assert.equal(process.argv.length,4);
assert.match(build,/^[a-f0-9]{40}$/);
assert.ok(["baseline","active","revoked"].includes(phase));

let raw="";
for await(const chunk of process.stdin){
 raw+=chunk;
 if(raw.length>4096)throw Error("Identité synthétique non conforme.");
}
let credential;
try{credential=JSON.parse(raw.replace(/^\uFEFF/,""));}
catch{throw Error("Identité synthétique non conforme.");}
finally{raw="";}
if(credential?.ref!=="rstazhtzkfftspusooqc"||credential.email!==email
  ||typeof credential.password!=="string"||typeof credential.totp!=="string")
 throw Error("Identité synthétique non conforme.");

const {chromium}=createRequire(import.meta.url)(process.env.P6ONE_QA_PLAYWRIGHT_PATH??"playwright");
const browser=await chromium.launch({channel:"chrome",headless:true,args:browserArgs});
try{
 const page=await browser.newPage({locale:"fr-FR",viewport:{width:1440,height:940}});
 page.setDefaultTimeout(15000);
 await assertQaBuild(page,build);
 await signInSynthetic(page,email,credential);
 const response=await page.request.get(origin+"/api/account/profile/read");
 assert.equal(response.status(),200);
 const actor=await response.json();
 assert.ok(actor.account?.email===email&&actor.account?.founder===false&&actor.security?.aal==="aal2",
  "Une session AAL2 du lecteur synthétique ORION est requise.");
 assert.ok(actor.organizations?.some(row=>row.id===orgId&&row.role==="external"&&row.status==="active"),
  "L’adhésion active Externe ORION est requise.");

 await page.route("**/*",route=>["GET","HEAD","OPTIONS"].includes(route.request().method())?route.continue():route.abort());
 let directoryReads=0;
 page.on("request",request=>{
  if(/\/rest\/v1\/(contacts|external_organizations)$/.test(new URL(request.url()).pathname))directoryReads++;
 });
 const scoped=(role,id)=>`${tenant}/tiers-consultation/${role}/${id}`;
 const label=page.getByRole("heading",{name:/^(Raison sociale|Legal name)$/});
 const card=page.locator("section[data-block-semantic]").filter({has:label});
 const heading=page.getByRole("heading",{name:/^(Consultation du tiers|Third-party consultation)$/});
 const denied=page.getByRole("heading",{name:/^(Tiers indisponible dans votre périmètre|Third party unavailable in your scope)$/});
 const read=path=>page.goto(origin+path,{waitUntil:"domcontentloaded"});
 async function assertDenied(){
  await denied.waitFor();
  assert.equal(await heading.count(),0);
  assert.equal(await card.count(),0);
 }
 async function assertActive(){
  await heading.waitFor();
  await card.getByText(legalName,{exact:true}).waitFor();
  const actual=(await card.innerText()).split(/\s*\n\s*/).filter(Boolean);
  assert.ok(actual.length===2&&/^(Raison sociale|Legal name)$/.test(actual[0])&&actual[1]===legalName,
   "La fiche doit restituer uniquement la raison sociale autorisée.");
 }

 const exactPath=scoped("client",clientId);
 await read(exactPath);
 for(let attempt=0;attempt<2;attempt++){
  assert.equal(new URL(page.url()).pathname,exactPath);
  await (phase==="active"?assertActive():assertDenied());
  if(attempt===0)await page.reload({waitUntil:"domcontentloaded"});
 }
 await read(scoped("client",otherId));
 await assertDenied();
 await read(scoped("supplier",clientId));
 await assertDenied();
 await read(tenant+"/commerce/tiers?entityView=contacts");
 await page.getByRole("heading",{name:/^(Accès refusé|Access denied)$/}).waitFor();
 assert.equal(await card.count(),0);
 assert.equal(directoryReads,0,"La session n’a pas à lire les registres Tiers ou Contacts.");
 await assertQaBuild(page,build);
 console.log("ADM20_QA_THIRD_PARTY",JSON.stringify({
  build,phase,role:"external",aal:"aal2",scope:"client",objectId:clientId,f5:true,
  exactView:phase==="active"?"legal_name_only":"denied",otherObjectDenied:true,otherRoleDenied:true,
  contactsWorkspaceDenied:true,directoryReads,
 }));
}finally{
 credential.password=credential.totp="";
 await browser.close();
}
