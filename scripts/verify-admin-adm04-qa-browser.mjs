import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {isAbsolute} from "node:path";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";
import {partialRecipientEmail,verifyPartialInvitationAccess} from "./admin-adm04-partial-recipe.mjs";
import {datedRecipientEmail,handoverOwnerId,handoverRecipientEmail,handoverRecipientId,parseDatedInvitationMode,runDatedRecipe} from "./admin-adm04-dated-recipe.mjs";

const ref="rstazhtzkfftspusooqc";
const orion="d3600000-0000-4000-8003-000000000000";
const nexa="d3600000-0000-4000-8002-000000000000";
const ownerEmail="orion-freelance.owner@demo360.example.test";
const inviteEmail="nexa-conseil.writer@demo360.example.test";
const invitationPath="/orion-freelance/admin/invitations";
const commandPath="/api/organizations/orion-freelance/admin/commands";
const claimPath="/api/organizations/orion-freelance/admin/invitation-claim";
const moduleLabels={commerce:/^(Commerce|Sales)$/,documents:/^(Documents|GED)$/,finance:/^Finance$/,
 pilotage:/^(Pilotage|Management)$/,profile:/^(Profil|Profile)$/,projects:/^(Projets|Projects)$/,
 quality:/^(Qualité|Quality)$/,resources:/^(Ressources|Resources)$/};
const wantedModules=Object.keys(moduleLabels);
const build=process.argv[2];
const mode=process.argv[3];
assert.match(build??"",/^[A-Za-z0-9_-]+$/,"Build QA exact requis.");
const execute=mode==="--execute";
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const partialPhase=mode?.match(/^--verify-partial-(before|active|revoked)$/)?.[1];
const partialInvitation=process.argv[4];
const datedMode=parseDatedInvitationMode(process.argv.slice(3));
if(partialPhase){
 assert.ok(process.argv.length<6&&(partialPhase==="before"?partialInvitation===undefined:uuid.test(partialInvitation??"")),
  "Les preuves après activation ou révocation exigent la référence exacte de l’invitation.");
}else if(!datedMode)assert.ok((mode===undefined||execute)&&process.argv.length<5,"Mode inconnu.");

const stdin=[];
let size=0;
if(process.stdin.isTTY)throw new Error("Le coffre synthétique doit être transmis par entrée standard.");
for await(const chunk of process.stdin){
 size+=chunk.length;
 if(size>8192)throw new Error("Entrée synthétique invalide.");
 stdin.push(chunk);
}
let input;
try{
 input=JSON.parse(Buffer.concat(stdin).toString("utf8").replace(/^\uFEFF/,""));
 const expectedActors=[["owner",ownerEmail]];
 if(execute||partialPhase)expectedActors.push(["recipient",partialPhase?partialRecipientEmail:inviteEmail]);
 if(datedMode)expectedActors.push(["recipient",datedMode.scope==="partial"?partialRecipientEmail:
  datedMode.scope==="handover"?handoverRecipientEmail:datedRecipientEmail]);
 if(input.ref!==ref||!expectedActors.every(([key,email])=>{
  const actor=input[key];
  return actor?.email===email&&uuid.test(actor.userId)&&typeof actor.password==="string"&&actor.password.length>=16&&
   typeof actor.totp==="string"&&/^[A-Z2-7]{16,128}=*$/.test(actor.totp);
 }))throw Error();
 if(datedMode?.scope==="handover"&&(input.owner.userId!==handoverOwnerId||input.recipient.userId!==handoverRecipientId))throw Error();
}catch{throw new Error("Identité synthétique non conforme.");}

const bundle=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(bundle)assert.ok(isAbsolute(bundle),"Le chemin Playwright doit être absolu.");
const {chromium}=createRequire(import.meta.url)(bundle??"playwright");

async function getProfile(page,email) {
 const result=await page.evaluate(async()=>{
  const response=await fetch("/api/account/profile/read",{cache:"no-store"});
  if(!response.ok)return {status:response.status};
  const {account,organizations,security}=await response.json();
  return {status:response.status,email:account?.email,founder:account?.founder,organizations,aal:security?.aal};
 });
 if(result.status!==200||result.email!==email||result.founder!==false||result.aal!=="aal2"||!Array.isArray(result.organizations)) {
  throw new Error("La session synthétique AAL2 n’est pas confirmée.");
 }
 return result.organizations;
}

async function go(page,path) {
 const response=await page.goto(origin+path,{waitUntil:"domcontentloaded"});
 assert.equal(new URL(page.url()).origin,origin,"La page a quitté l’origine QA privée.");
 return response;
}
async function confirmBuild(page) {
 await assertQaBuild(page,build);
}

const getProbe=page=>async path=>{
 const response=await page.request.get(origin+path,{maxRedirects:0,timeout:10000});
 return {status:response.status(),data:response.ok()&&path.startsWith("/api/ui-context?")?await response.json():null};
};

async function observePartialRecipe(browser,ownerPage) {
 const recipientPage=await browser.newPage({viewport:{width:1440,height:940}});
 await signInSynthetic(recipientPage,partialRecipientEmail,input.recipient);
 const identity=await recipientPage.request.get(origin+"/api/auth/invitation-claim",{maxRedirects:0,timeout:10000});
 assert.equal(identity.status(),200,"La référence Auth AAL2 du destinataire est indisponible.");
 assert.equal((await identity.json()).userId,input.recipient.userId,"La référence Auth ne correspond pas au destinataire de recette.");
 if(partialInvitation){
  const id=partialInvitation.toLowerCase();
  assert.equal(await transcriptState(ownerPage,id),"activated","Le rattachement demandé n’est pas confirmé.");
  await go(ownerPage,invitationPath+"?admin_invitation="+id);
  const drawer=ownerPage.getByRole("dialog");
  await drawer.getByText(partialRecipientEmail,{exact:true}).waitFor({timeout:15000});
  const preparedModules=drawer.locator("dl > div").filter({has:ownerPage.getByText(/^(Modules préparés|Prepared modules)$/)}).locator("dd");
  assert.match((await preparedModules.innerText()).trim(),/^(Projets|Projects)$/,"Le détail de l’invitation ne confirme pas Projets seul.");
  if(partialPhase==="revoked"){
   const history=await ownerPage.request.get(origin+"/api/organizations/orion-freelance/admin/membership-history?user="+encodeURIComponent(input.recipient.userId),
    {maxRedirects:0,timeout:10000});
   assert.equal(history.status(),200,"L’historique de révocation ORION est indisponible.");
   const receipt=await history.json();
   assert.ok(receipt.organization_id===orion&&receipt.user_id===input.recipient.userId&&receipt.rows?.[0]?.action==="admin.revoke_membership",
    "La dernière opération d’adhésion n’atteste pas cette révocation.");
  }
 }
 await verifyPartialInvitationAccess({
  phase:partialPhase,ownerGet:getProbe(ownerPage),recipientGet:getProbe(recipientPage),
  getRecipientMemberships:()=>getProfile(recipientPage,partialRecipientEmail),
  reloadRecipient:async()=>{
   await recipientPage.reload({waitUntil:"domcontentloaded"});
   assert.equal(recipientPage.url(),origin+"/profile","Le profil n’est pas resté accessible après rechargement.");
  },
 });
 await confirmBuild(recipientPage);
 console.log("ADM04_QA_PARTIAL_ACCESS_OBSERVED",partialPhase,build);
}

async function ownerPreflight(ownerPage) {
 const open=ownerPage.getByRole("button",{name:/^(Préparer une invitation|Prepare an invitation)$/i});
 await go(ownerPage,"/orion-freelance/admin");
 const header=ownerPage.getByRole("columnheader",{name:/^(Licences disponibles|Available seats)/});
 await header.first().waitFor({timeout:15000});
 const capacity=await header.first().evaluate(cell=>{
  const index=[...cell.parentElement.children].indexOf(cell);
  const rows=Array.from(cell.closest("table")?.querySelectorAll("tbody tr")??[]);
  return rows.length===1 ? rows[0].children[index]?.innerText?.trim() : null;
 });
 assert.match(capacity??"",/^\d+$/,"La capacité synthétique n’est pas attestée.");
 const seats=Number(capacity);
 console.log("ADM04_QA_ORION_AVAILABLE_SEATS",seats);
 assert.ok(seats>0,"Aucun siège disponible dans ORION. Aucune invitation créée.");
 await go(ownerPage,invitationPath);
 await open.waitFor({timeout:15000});
 if(execute)assert.equal(await ownerPage.getByText(inviteEmail,{exact:true}).count(),0,"Une invitation existe déjà pour ce destinataire.");
 await open.click();
 const dialog=ownerPage.getByRole("dialog",{name:/^(Préparer une invitation|Prepare an invitation)$/i});
 await dialog.waitFor();
 const capacityModules=[];
 for(const [key,label] of Object.entries(moduleLabels)){
  const checkbox=dialog.getByRole("checkbox",{name:label});
  if(await checkbox.count()===1&&await checkbox.isEnabled())capacityModules.push(key);
 }
 console.log("ADM04_QA_INVITATION_AVAILABLE_CHOICES",await dialog.locator("fieldset label").allTextContents());
 if(capacityModules.length!==wantedModules.length){
  const access=await ownerPage.evaluate(async()=>{
   const response=await fetch("/api/ui-context?reference=orion-freelance",{cache:"no-store"});
   const data=response.ok?await response.json():null;
   return {status:response.status,modules:data?.allowedModules,admin:data?.canAdmin};
  });
  assert.equal(access.status,200,"Le contexte canonique de licence n’est pas disponible.");
  assert.equal(access.admin,true,"L’autorité d’administration ORION n’est pas attestée.");
  assert.ok(Array.isArray(access.modules)&&wantedModules.filter(key=>key!=="profile").every(key=>access.modules.includes(key)),
   "Les modules métier ne sont pas confirmés par le contexte canonique.");
  console.log("ADM04_QA_INVITATION_UI_MODULES_MISSING",capacityModules.length);
  return null;
 }
 console.log("ADM04_QA_INVITATION_MODULES",capacityModules.join(","));
 return dialog;
}

function observePost(page,path,action) {
 return page.waitForResponse(response=>{
  const request=response.request();
  const url=new URL(response.url());
  if(url.origin!==origin||url.pathname!==path||request.method()!=="POST")return false;
  return !action||request.postDataJSON()?.action===action;
 },{timeout:15000});
}
const stateMessage=(page,pattern)=>page.getByRole("status").filter({hasText:pattern}).first();
const reason="Recette ADM-04 V7 ORION et membre NEXA existant";
const cleanupReason="Fin de recette ADM-04 V7, retrait de l’accès ORION synthétique";
async function transcriptState(page,id) {
 const result=await page.evaluate(async({claimPath,id})=>{
  const response=await fetch(claimPath+"?invitation="+encodeURIComponent(id),{cache:"no-store"});
  if(!response.ok)return {status:response.status};
  const data=await response.json();
  return {status:response.status,id:data.invitation_id,tenant:data.organization_id,state:data.state};
 },{claimPath,id});
 if(result.status===404)return null;
 if(result.status!==200||result.id!==id||result.tenant!==orion)throw new Error("État serveur de l’invitation non confirmé.");
 return result.state;
}
async function cleanupInvitation(ownerPage,recipientPage,id,recipientId) {
 const state=await transcriptState(ownerPage,id);
 if(!state||state==="closed"||state==="expired")return;
 const action=state==="activated"?"suspend_membership":"cancel_invitation";
 const targetId=action==="suspend_membership"?recipientId:id;
 const result=await ownerPage.evaluate(async({commandPath,action,targetId,tenantId,reason})=>{
  const response=await fetch(commandPath,{
   method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({action,targetId,tenantId,reason,payload:{}}),
  });
  const reply=await response.json();
  return {status:response.status,verified:reply.verified,action:reply.action,tenant:reply.tenantId,target:reply.targetId};
 },{commandPath,action,targetId,tenantId:orion,reason:cleanupReason});
 assert.ok(result.status===200&&result.verified===true&&result.action===action&&result.tenant===orion&&result.target===targetId,
  "Nettoyage ciblé non confirmé.");
 if(action==="suspend_membership"){
  await recipientPage.reload({waitUntil:"domcontentloaded"});
  const memberships=await getProfile(recipientPage,inviteEmail);
  assert.ok(!memberships.some(row=>row.id===orion&&row.status==="active"),"Accès ORION toujours actif après suspension.");
  assert.ok(memberships.some(row=>row.id===nexa&&row.role==="member"&&row.status==="active"),"Affiliation NEXA altérée.");
 }else{
  assert.equal(await transcriptState(ownerPage,id),"closed","L’invitation annulée demeure active.");
 }
 console.log("ADM04_QA_CLEANUP",action);
}

async function runInvitationCycle(ownerPage,recipientPage,dialog,recipient) {
 let id;
 const capture=request=>{
  if(new URL(request.url()).origin!==origin||new URL(request.url()).pathname!==commandPath||request.method()!=="POST")return;
  const body=request.postDataJSON();
  if(body?.action==="create_invitation"&&body.tenantId===orion&&body.payload?.email===inviteEmail&&uuid.test(body.targetId)){
   id=body.targetId;
  }
 };
 ownerPage.on("request",capture);
 try {
  let creationStatus,created;
  if(dialog){
   await dialog.locator('input[type="email"]').fill(inviteEmail);
   await dialog.getByLabel(/^(Rôle prévu|Rôle|Intended role|Role)$/i).selectOption("member");
   for(const match of Object.values(moduleLabels))await dialog.getByRole("checkbox",{name:match}).check();
   await dialog.locator("textarea").fill(reason);
   const createdResponse=observePost(ownerPage,commandPath,"create_invitation");
   await dialog.getByRole("button",{name:/^(Confirmer|Confirm)$/}).click();
   const creation=await createdResponse;
   creationStatus=creation.status();
   created=await creation.json();
  }else{
   const expectedId=randomUUID();
   const result=await ownerPage.evaluate(async({commandPath,expectedId,tenantId,email,reason,module_keys})=>{
    const response=await fetch(commandPath,{
     method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
     body:JSON.stringify({action:"create_invitation",targetId:expectedId,tenantId,reason,
      payload:{email,role:"member",first_name:"",last_name:"",module_keys}}),
    });
    return {status:response.status,body:await response.json()};
   },{commandPath,expectedId,tenantId:orion,email:inviteEmail,reason,module_keys:wantedModules});
   creationStatus=result.status;
   created=result.body;
  }
  if(creationStatus!==200)throw new Error("Préparation refusée : "+String(created?.error??creationStatus));
  assert.ok(id&&created.verified&&created.targetId===id&&created.tenantId===orion&&created.result?.sent_at===null&&
   created.result?.email_sent===false&&created.result?.status==="pending","Reçu de préparation incohérent.");
  assert.deepEqual(created.result.module_keys,wantedModules);
  if(dialog)await stateMessage(ownerPage,/Invitation préparée et confirmée|Invitation prepared and confirmed/).waitFor();
  console.log("ADM04_QA_PREPARED_NO_MAIL",dialog?"FORM":"APP_API",id);
  await go(ownerPage,invitationPath+"?admin_invitation="+id);
  const panel=ownerPage.getByRole("region",{name:/^(Rattacher un compte existant|Attach an existing account)$/});
  const prepare=panel.getByRole("button",{name:/^(Préparer le rattachement|Prepare attachment)$/});
  await prepare.waitFor();
  await panel.getByLabel(/^(Identifiant du compte Auth existant|Existing Auth account ID)$/).fill(recipient.userId);
  await panel.locator("textarea").fill(reason);
  const preparedResponse=observePost(ownerPage,claimPath,"prepare");
  await prepare.click();
  const prepared=await preparedResponse;
  await prepared.finished();
  if(!prepared.ok())throw new Error("Rattachement non préparé : "+String((await prepared.json())?.error??prepared.status()));
  const tokenBox=panel.locator("code");
  await tokenBox.waitFor();
  let token=(await tokenBox.textContent())?.trim();
  if(!/^[a-f0-9]{64}$/.test(token??""))throw new Error("Le code de test n’a pas été affiché.");
  console.log("ADM04_QA_ATTACHMENT_PREPARED");

  await go(recipientPage,"/invitation-rattachement");
  await recipientPage.getByLabel(/^(Identifiant de l’organisation|Organization ID)$/).fill(orion);
  await recipientPage.getByLabel(/^(Identifiant de l’invitation|Invitation ID)$/).fill(id);
  await recipientPage.locator('input[type="password"]').fill(token);
  token=null;
  const verifiedResponse=observePost(recipientPage,"/api/auth/invitation-claim");
  await recipientPage.getByRole("button",{name:/^(Vérifier|Verify)$/}).click();
  const verified=await verifiedResponse;
  const verifiedBody=await verified.json();
  if(!verified.ok()||verifiedBody.state!=="verified")throw new Error("Code de recette non vérifié : "+String(verifiedBody?.error??verified.status()));
  await stateMessage(recipientPage,/Le code a été vérifié|The code was verified/).waitFor();
  const beforeActivation=await getProfile(recipientPage,inviteEmail);
  assert.ok(!beforeActivation.some(row=>row.id===orion),"La vérification du code a donné accès avant activation.");
  console.log("ADM04_QA_VERIFIED_WITHOUT_ACTIVATION");

  await ownerPage.reload({waitUntil:"domcontentloaded"});
  const activate=panel.getByRole("button",{name:/^(Activer le rattachement|Activate attachment)$/});
  await activate.waitFor();
  assert.equal(await panel.locator("code").count(),0,"Le code à usage unique demeure affiché après rechargement.");
  await panel.locator("textarea").fill(reason);
  const activationResponse=observePost(ownerPage,claimPath,"activate");
  await activate.click();
  const activated=await activationResponse;
  const activatedBody=await activated.json();
  if(!activated.ok()||activatedBody.state!=="activated")throw new Error("L’activation n’est pas confirmée : "+String(activatedBody?.error??activated.status()));
  await stateMessage(ownerPage,/Le compte est rattaché à l’organisation|The account is attached/).waitFor();
  await ownerPage.reload({waitUntil:"domcontentloaded"});
  await stateMessage(ownerPage,/Le compte est rattaché à l’organisation|The account is attached/).waitFor();
  await go(recipientPage,"/profile");
  const activatedMembership=await getProfile(recipientPage,inviteEmail);
  assert.ok(activatedMembership.some(row=>row.id===orion&&row.role==="member"&&row.status==="active"),"Adhésion ORION active non persistante.");
  assert.ok(activatedMembership.some(row=>row.id===nexa&&row.role==="member"&&row.status==="active"),"Adhésion d’origine altérée.");
  const verifyRights=await recipientPage.evaluate(async()=>{
   const response=await fetch("/api/ui-context?reference=orion-freelance",{cache:"no-store"});
   if(!response.ok)return {status:response.status};
   const data=await response.json();
   return {status:200,allowedModules:data.allowedModules,canAdmin:data.canAdmin};
  });
  assert.equal(verifyRights.status,200,"Le contexte métier d’ORION n’a pas été retrouvé.");
  assert.ok(Array.isArray(verifyRights.allowedModules)&&verifyRights.allowedModules.includes("projects")&&
   verifyRights.canAdmin===false,"Droits effectifs du profil membre non démontrés.");
  console.log("ADM04_QA_ACTIVATED_MEMBER_F5_AND_MODULES",id);
 } finally {
  ownerPage.off("request",capture);
  if(id)await cleanupInvitation(ownerPage,recipientPage,id,recipient.userId);
 }
}

const browser=await chromium.launch({
 channel:"chrome",headless:true,
 args:browserArgs,
});
try{
 const ownerPage=await browser.newPage({viewport:{width:1440,height:940}});
 await go(ownerPage,"/profile");
 await confirmBuild(ownerPage);
 await signInSynthetic(ownerPage,ownerEmail,input.owner);
 const ownerMembership=await getProfile(ownerPage,ownerEmail);
 assert.ok(ownerMembership.some(row=>row.id===orion&&row.role==="owner"&&row.status==="active"),"Le propriétaire ORION n’est pas confirmé.");
 if(datedMode){
  await runDatedRecipe({browser,ownerPage,ownerMembership,recipient:input.recipient,getProfile,getProbe,go,observePost,mode:datedMode});
 }else if(partialPhase){
  await observePartialRecipe(browser,ownerPage);
 }else if(execute){
  const dialog=await ownerPreflight(ownerPage);
  const recipientPage=await browser.newPage({viewport:{width:1440,height:940}});
  await signInSynthetic(recipientPage,inviteEmail,input.recipient);
  const recipientMembership=await getProfile(recipientPage,inviteEmail);
  assert.ok(recipientMembership.some(row=>row.id===nexa&&row.role==="member"&&row.status==="active"),"Le membre NEXA n’est pas confirmé.");
  assert.ok(!recipientMembership.some(row=>row.id===orion),"Une affiliation ORION existe déjà dans le profil cible.");
  await runInvitationCycle(ownerPage,recipientPage,dialog,input.recipient);
 }else{
  const dialog=await ownerPreflight(ownerPage);
  assert.ok(dialog,"Le formulaire n’affiche pas toutes les options d’invitation attendues.");
  console.log("ADM04_QA_INVITATION_OPTIONS_OWNER_AAL2_PASS",build);
 }
} catch (error) {
 const message=error instanceof Error?error.message.split("\n")[0]:"Échec inattendu";
 console.error("ADM04_QA_FAILED",message);
 process.exitCode=1;
} finally {
 await browser.close();
 input=null;
}
