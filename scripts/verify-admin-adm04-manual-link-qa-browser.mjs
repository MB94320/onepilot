import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute} from "node:path";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";
import {partialRecipientEmail,partialTargetTenant} from "./admin-adm04-partial-recipe.mjs";
import {invitationReferencePath,normalizeInvitationClaimId} from "../src/lib/admin/adminInvitationClaim.ts";

const ref="rstazhtzkfftspusooqc";
const historicalInvitation="99bf289b-5080-4cb4-8ebb-01bd10908a37";
const [build]=process.argv.slice(2);
assert.equal(process.argv.length,3,"Le build exact est le seul argument attendu.");
assert.match(build??"",/^[A-Za-z0-9_-]+$/,"Le build exact doit être renseigné.");
const path=invitationReferencePath(partialTargetTenant,historicalInvitation);
const checkContinuity=process.env.P6ONE_QA_ADM04_CONTINUITY==="1";

let raw="";
if(process.stdin.isTTY)throw new Error("Le coffre synthétique doit être transmis par entrée standard.");
for await(const chunk of process.stdin){
 raw+=chunk;
 if(raw.length>8192)throw new Error("Entrée de recette invalide.");
}
let recipient;
try{
 const payload=JSON.parse(raw.replace(/^\uFEFF/,""));
 recipient=payload.recipient;
 if(payload.ref!==ref||recipient?.email!==partialRecipientEmail||!normalizeInvitationClaimId(recipient.userId)||
  typeof recipient.password!=="string"||recipient.password.length<16||
  typeof recipient.totp!=="string"||!/^[A-Z2-7]{16,128}=*$/.test(recipient.totp))throw Error();
}catch{throw new Error("Identité synthétique non conforme.");}
raw="";

const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"Le chemin Playwright doit être absolu.");
const {chromium}=createRequire(import.meta.url)(bundle??"playwright");
const browser=await chromium.launch({channel:"chrome",headless:true,args:browserArgs});

try{
 const page=await browser.newPage({locale:"fr-FR",viewport:{width:1440,height:940}});
 let mutationAttempts=0;
 await page.route(/\/api\/(?:auth\/invitation-claim|organizations\/[^/]+\/admin\/(?:commands|invitation-claim))(?:\?|$)/,route=>{
  if(["GET","HEAD"].includes(route.request().method()))return route.continue();
  mutationAttempts++;
  return route.abort();
 });
 await page.goto(origin+"/login",{waitUntil:"domcontentloaded"});
 await assertQaBuild(page,build);
 const anonymous=await page.request.get(origin+path,{maxRedirects:0,timeout:10000});
 assert.ok([302,303,307,308].includes(anonymous.status()),"La page destinataire doit rester protégée.");
 const redirect=new URL(anonymous.headers().location,origin);
 assert.equal(redirect.origin,origin);
 assert.equal(redirect.pathname,"/login");
 assert.equal(redirect.searchParams.get("next"),path,"La connexion doit garder le lien sans code.");

 const login=await page.goto(origin+path,{waitUntil:"domcontentloaded"});
 assert.equal(login?.status(),200);
 assert.equal(page.url(),redirect.href);
 await signInSynthetic(page,partialRecipientEmail,recipient,{destination:path,alreadyAtLogin:true});
 const profile=await page.request.get(origin+"/api/account/profile/read",{maxRedirects:0,timeout:10000});
 assert.equal(profile.status(),200);
 const identity=await profile.json();
 assert.equal(identity.account?.email,partialRecipientEmail);
 assert.equal(identity.account?.founder,false);
 assert.equal(identity.security?.aal,"aal2");
 if(checkContinuity){
  // The authentication challenge above establishes AAL2. From here on the
  // invitation and embedded MFA controls are exercised in read-only mode.
  await page.route(/\/auth\/v1\/factors(?:\/|\?|$)/,route=>{
   if(["GET","HEAD","OPTIONS"].includes(route.request().method()))return route.continue();
   mutationAttempts++;
   return route.abort();
  });
  await page.locator("summary").filter({hasText:/^(Configurer le double facteur|Set up two-factor authentication)$/}).click();
  await page.getByText(/(?:Niveau courant|Current level) · (?:AAL2 vérifié|AAL2 verified)/).waitFor({timeout:15000});
  const reference=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/auth/invitation-claim"&&response.request().method()==="GET");
  await page.getByRole("button",{name:/^(Afficher ma référence|Show my reference)$/}).click();
  const response=await reference;
  assert.equal(response.status(),200);
  assert.deepEqual(await response.json(),{userId:recipient.userId},"La référence doit provenir exclusivement du compte confirmé.");
  await page.getByText(recipient.userId,{exact:true}).waitFor({timeout:15000});
 }


 for(let attempt=1;attempt<=2;attempt++){
  const url=new URL(page.url());
  assert.equal(url.origin,origin);
  assert.equal(url.pathname,"/invitation-rattachement");
  assert.deepEqual([...url.searchParams.entries()],[["organization",partialTargetTenant],["invitation",historicalInvitation]]);
  assert.equal(url.hash,"");
  const org=page.getByLabel(/^(Identifiant de l’organisation|Organization ID)$/);
  const invitation=page.getByLabel(/^(Identifiant de l’invitation|Invitation ID)$/);
  const code=page.getByLabel(/^(Code à usage unique|One-time code)$/);
  await org.waitFor({timeout:15000});
  assert.equal(await org.inputValue(),partialTargetTenant);
  assert.equal(await invitation.inputValue(),historicalInvitation);
  assert.equal(await code.inputValue(),"");
  assert.equal(await code.getAttribute("type"),"password");
  assert.ok(await code.evaluate(input=>input.required));
  assert.ok(await page.getByRole("button",{name:/^(Vérifier|Verify)$/}).isDisabled());
  if(attempt===1){
   const reloaded=await page.reload({waitUntil:"domcontentloaded"});
   assert.equal(reloaded?.status(),200);
  }
 }
 await assertQaBuild(page,build);
 assert.equal(mutationAttempts,0,"Une mutation inattendue a été bloquée.");
 console.log("ADM04_QA_MANUAL_LINK_PASS",JSON.stringify({
  build,tenant:partialTargetTenant,invitation:historicalInvitation,aal:"aal2",member:"ASTERIA writer",
  anonymousRedirect:true,returnAfterMfa:true,prefillAfterF5:true,codeRequired:true,codeInUrl:false,invitationMutations:0,
  ...(checkContinuity?{inlineMfaAal2Read:true,confirmedAccountReferenceRead:true}:{}),
 }));
}catch(error){
 console.error("ADM04_QA_MANUAL_LINK_FAILED",error instanceof Error?error.message.split("\n")[0]:"Échec inattendu");
 process.exitCode=1;
}finally{
 await browser.close();
 recipient=null;
}
