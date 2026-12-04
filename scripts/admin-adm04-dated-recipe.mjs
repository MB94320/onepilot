import assert from "node:assert/strict";
import {formatP6DateTime} from "../src/lib/p6-ui/formatters.ts";
import {origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";
import {partialHomeTenant,partialRecipientEmail,partialTargetTenant,verifyPartialInvitationAccess} from "./admin-adm04-partial-recipe.mjs";

export const datedCompanyId="7c6d9571-76da-45e1-a5e4-0ec651404afd";
export const datedRecipientEmail="orion-freelance.reader@demo360.example.test";
const companySlug="qa-v1-entreprise-20261203";
const orion="d3600000-0000-4000-8003-000000000000";
const nexa="nexa-conseil";
const profilePath="/api/account/profile/read";
const fullModuleLabels={
 commerce:/^(Commerce|Sales)$/,documents:/^(Documents|GED)$/,finance:/^Finance$/,
 pilotage:/^(Pilotage|Management)$/,profile:/^(Profil|Profile)$/,projects:/^(Projets|Projects)$/,
 quality:/^(Qualité|Quality)$/,resources:/^(Ressources|Resources)$/,
};
const moduleKeys=Object.keys(fullModuleLabels);
const company={tenant:datedCompanyId,slug:companySlug,email:datedRecipientEmail,homeTenant:orion,homeRole:"external",
 modules:moduleKeys,compatibility:"complete",proof:"COMPANY",reason:"Recette ADM-04, adhésion membre temporaire sur la société synthétique"};
const partial={tenant:partialTargetTenant,slug:"orion-freelance",email:partialRecipientEmail,homeTenant:partialHomeTenant,homeRole:"member",
 modules:["projects"],compatibility:"partial_ceiling",proof:"PARTIAL_ORION",reason:"Recette ADM-04, rattachement temporaire ORION limité à Projets"};
const revokeReason="Recette ADM-04, révocation ciblée de l’adhésion temporaire";
const isUuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value??"");

export function parseDatedInvitationMode(args){
 const [mode,confirmation,invitation]=args;
 const phases={
  "--verify-company-dated-preflight":"before","--execute-company-dated":"execute","--revoke-company-dated":"revoke",
  "--verify-orion-partial-dated-preflight":"before","--execute-orion-partial-dated":"execute","--revoke-orion-partial-dated":"revoke",
 };
 if(!Object.hasOwn(phases,mode))return null;
 const phase=phases[mode];
 const isPartial=mode.includes("-orion-partial-");
 const recipe=isPartial?partial:company;
 assert.ok(phase==="before" ? args.length===1 : confirmation===recipe.tenant&&
  (phase==="execute"?args.length===2:args.length===3&&isUuid(invitation)),
 "La mutation exige l’identifiant exact du tenant de recette et la révocation exige l’invitation exacte.");
 return {phase,invitation:invitation?.toLowerCase(),...(isPartial?{scope:"partial"}:{})};
}

export function datedMembershipEnd(serverDate,now=Date.now()){
 const server=Date.parse(serverDate);
 assert.ok(Number.isFinite(server)&&Math.abs(now-server)<=60_000,"L’heure UTC du serveur n’est pas confirmée.");
 return new Date(Math.floor((server+19*60_000)/60_000)*60_000).toISOString();
}

const claimPanel=page=>page.getByRole("region",{name:/^(Rattacher un compte existant|Attach an existing account)$/});
const statusMessage=(page,pattern)=>page.getByRole("status").filter({hasText:pattern}).first();
const positiveActivation=/Le compte est rattaché à l’organisation|The account is attached/;
const revisionRef=(page,tenant)=>page.locator('[data-admin-scope="tenant"][data-admin-tenant="'+tenant+'"]');

async function exactTenant(page,recipe){
 await revisionRef(page,recipe.tenant).waitFor({timeout:15000});
}

async function currentClaim(page,id,recipe){
 const response=await page.request.get(origin+recipe.claim+"?invitation="+encodeURIComponent(id),{maxRedirects:0,timeout:10000});
 assert.equal(response.status(),200,"L’état du rattachement n’est pas disponible.");
 const data=await response.json();
 assert.equal(data.organization_id,recipe.tenant);
 assert.equal(data.invitation_id,id);
 assert.equal(Object.hasOwn(data,"token"),false);
 return data;
}

const keepsHome=(memberships,recipe)=>memberships.some(row=>row.id===recipe.homeTenant&&row.role===recipe.homeRole&&row.status==="active");

async function assertInvitationAvailable(page,recipe){
 const email=page.getByText(recipe.email,{exact:true});
 if(recipe.proof!=="PARTIAL_ORION"){
  assert.equal(await email.count(),0,"Une invitation existe déjà pour ce destinataire.");
  return;
 }
 const prior=page.getByRole("row").filter({has:email});
 for(const row of await prior.all()){
  const closed=row.getByRole("cell",{name:/^(Révoquée|Revoked|Expirée|Expired|Échec|Failed)$/i});
  assert.ok(await closed.count()>0,"Une invitation ouverte ou non qualifiée existe déjà pour ce destinataire.");
 }
}

async function checkedMembership({ownerPage,recipientPage,recipient,getProfile,go,recipe,endsAt,allowExpired=false,verifyAccess=true}){
 await go(recipientPage,"/profile");
 await recipientPage.reload({waitUntil:"domcontentloaded"});
 const memberships=await getProfile(recipientPage,recipe.email);
 assert.ok(keepsHome(memberships,recipe),"L’affiliation d’origine du destinataire n’est pas confirmée.");
 const expired=allowExpired&&Date.parse(endsAt)<=Date.now();
 if(!expired){
  assert.ok(memberships.some(row=>row.id===recipe.tenant&&row.role==="member"&&
   (row.status==="active"||(!verifyAccess&&row.status==="suspended"))),"L’adhésion temporaire n’est pas confirmée après F5.");
 }
 await go(ownerPage,recipe.administration+"/users?admin_user="+encodeURIComponent(recipient.userId));
 await exactTenant(ownerPage,recipe);
 const details=ownerPage.getByRole("dialog");
 await details.getByText(recipe.email,{exact:true}).waitFor({timeout:15000});
 const affiliations=details.getByRole("region",{name:/^(Appartenances par organisation|Memberships by organization)$/i});
 const storedEnd=affiliations.locator("time[datetime]");
 if(await storedEnd.count()===1){
  assert.equal(Date.parse(await storedEnd.getAttribute("datetime")),Date.parse(endsAt),"L’échéance de l’adhésion diffère du reçu.");
 }else{
  const term=affiliations.getByText("Échéance de l’adhésion (UTC)",{exact:true}).or(
   affiliations.getByText("Membership expires (UTC)",{exact:true}));
  assert.equal(await term.count(),1,"L’échéance enregistrée du membre n’est pas disponible dans la fiche ciblée.");
  const value=await term.evaluate(node=>node.nextElementSibling?.textContent?.trim());
  assert.ok(["fr","en"].some(locale=>formatP6DateTime(endsAt,{locale,timeZone:"UTC"})===value),"La valeur UTC affichée après F5 diffère du reçu.");
 }
 // A failed access assertion must not prevent targeted removal of this exact membership.
 if(!verifyAccess)return;
 const ui=await recipientPage.request.get(origin+"/api/ui-context?reference="+recipe.slug,{maxRedirects:0,timeout:10000});
 if(expired){
  assert.equal(ui.status(),403,"L’autorisation reste active après l’échéance confirmée.");
  return;
 }
 assert.equal(ui.status(),200);
 const effective=await ui.json();
 assert.equal(effective.canAdmin,false,"Le membre ne doit pas recevoir Administration.");
 assert.deepEqual([...effective.allowedModules].sort(),recipe.modules.filter(key=>key!=="profile").sort(),
  "Les droits métier effectifs diffèrent du profil proposé. Profil relève de l’espace personnel.");
 const foreign=await recipientPage.request.get(origin+"/api/organizations/"+nexa+"/business?module=projects",{maxRedirects:0,timeout:10000});
 assert.equal(foreign.status(),403,"Le tenant NEXA doit rester inaccessible.");
}

async function assertPartialAccess({ownerPage,recipientPage,getProfile,getProbe,recipe},phase){
 if(recipe.proof!=="PARTIAL_ORION")return;
 const recipientGet=getProbe(recipientPage);
 await verifyPartialInvitationAccess({
  phase,ownerGet:getProbe(ownerPage),recipientGet,
  getRecipientMemberships:()=>getProfile(recipientPage,recipe.email),
  reloadRecipient:async()=>{
   await recipientPage.reload({waitUntil:"domcontentloaded"});
   assert.equal(recipientPage.url(),origin+"/profile","Le profil n’est pas resté accessible après rechargement.");
  },
 });
 if(phase==="active"){
  const excludedReads=[
   "/business?module=commerce","/documents/catalog","/quality/audits","/pilotage/access-registry",
  ];
  const results=await Promise.all(excludedReads.map(path=>recipientGet(recipe.tenantApi+path)));
  excludedReads.forEach((path,index)=>assert.equal(results[index].status,403,"Lecture hors périmètre : "+path));
 }
}

async function runDatedInvitation(scope){
 const {ownerPage,recipientPage,recipient,getProfile,go,observePost,recipe}=scope;
 await go(ownerPage,recipe.invitations);
 await exactTenant(ownerPage,recipe);
 await assertInvitationAvailable(ownerPage,recipe);
 await ownerPage.getByRole("button",{name:/^(Préparer une invitation|Prepare an invitation)$/i}).click();
 const create=ownerPage.getByRole("dialog",{name:/^(Préparer une invitation|Prepare an invitation)$/i});
 await create.waitFor();
 const term=create.getByLabel(/^(Fin d’adhésion \(facultative, heure locale\)|Membership expiry \(optional, local time\))$/);
 assert.equal(await term.count(),1,"La capacité d’échéance facultative n’est pas active.");
 const clock=await ownerPage.request.get(origin+profilePath,{maxRedirects:0,timeout:10000,headers:{"Cache-Control":"no-cache"}});
 assert.equal(clock.status(),200);
 const endsAt=datedMembershipEnd(clock.headers().date);
 const inputDate=await ownerPage.evaluate(instant=>{
  const date=new Date(instant);
  const pad=value=>String(value).padStart(2,"0");
  return date.getFullYear()+"-"+pad(date.getMonth()+1)+"-"+pad(date.getDate())+"T"+pad(date.getHours())+":"+pad(date.getMinutes());
 },endsAt);
 await term.fill(inputDate);
 assert.equal(await term.evaluate(element=>new Date(element.value).toISOString()),endsAt,
  "L’échéance locale ne correspond pas à l’instant UTC sélectionné.");
 await create.locator('input[type="email"]').fill(recipe.email);
 const intendedRole=create.locator('select:has(option[value="member"])');
 assert.equal(await intendedRole.inputValue(),"member","Le formulaire doit conserver le rôle Membre par défaut.");
 for(const [key,label] of Object.entries(fullModuleLabels)){
  const checkbox=create.getByRole("checkbox",{name:label});
  if(recipe.modules.includes(key))await checkbox.check();
  else if(await checkbox.count()===1&&await checkbox.isChecked())await checkbox.uncheck();
 }
 assert.equal(await create.locator('input[type="checkbox"]:checked').count(),recipe.modules.length,
  "Le formulaire ne contient pas exactement les modules autorisés pour cette recette.");
 await create.locator("textarea").fill(recipe.reason);
 const writing=observePost(ownerPage,recipe.commands,"create_invitation");
 await create.getByRole("button",{name:/^(Confirmer|Confirm)$/}).click();
 const write=await writing;
 const body=write.request().postDataJSON();
 assert.equal(body.tenantId,recipe.tenant);
 assert.equal(body.payload.email,recipe.email);
 assert.deepEqual([...body.payload.module_keys].sort(),[...recipe.modules].sort());
 assert.equal(body.payload.ends_at,endsAt);
 assert.ok(isUuid(body.targetId));
 const id=body.targetId.toLowerCase();
 console.log("ADM04_QA_"+recipe.proof+"_DATED_INVITATION_REFERENCE",recipe.tenant,id,endsAt);
 const created=await write.json();
 assert.ok(write.ok()&&created.verified===true&&created.tenantId===recipe.tenant&&created.targetId===id&&
  created.result?.sent_at===null&&created.result?.email_sent===false&&created.result?.status==="pending",
  "Préparation sans envoi non confirmée.");
 assert.equal(Date.parse(created.result.ends_at),Date.parse(endsAt));

 await go(ownerPage,recipe.invitations+"?admin_invitation="+id);
 await exactTenant(ownerPage,recipe);
 const profile=await currentClaim(ownerPage,id,recipe);
 assert.equal(profile.state,"unprepared");
 assert.equal(profile.profile?.compatibility,recipe.compatibility,"Le contrat serveur du profil d’invitation n’est pas actif.");
 assert.deepEqual(profile.profile?.selected_modules,[...recipe.modules].sort());
 const panel=claimPanel(ownerPage);
 await panel.getByLabel(/^(Identifiant du compte Auth existant|Existing Auth account ID)$/).fill(recipient.userId);
 await panel.locator("textarea").fill(recipe.reason);
 const preparing=observePost(ownerPage,recipe.claim,"prepare");
 await panel.getByRole("button",{name:/^(Préparer le rattachement|Prepare attachment)$/}).click();
 const prepared=await preparing;
 assert.ok(prepared.ok(),"Le rattachement n’est pas prêt.");
 await panel.locator("code").waitFor();
 let token=(await panel.locator("code").textContent())?.trim();
 assert.ok(/^[a-f0-9]{64}$/.test(token??""),"Code de rattachement absent.");
 assert.equal(Date.parse((await currentClaim(ownerPage,id,recipe)).expires_at),Date.parse(endsAt));

 await go(recipientPage,"/invitation-rattachement");
 await recipientPage.getByLabel(/^(Identifiant de l’organisation|Organization ID)$/).fill(recipe.tenant);
 await recipientPage.getByLabel(/^(Identifiant de l’invitation|Invitation ID)$/).fill(id);
 await recipientPage.locator('input[type="password"]').fill(token);
 token=null;
 const verifying=observePost(recipientPage,"/api/auth/invitation-claim");
 await recipientPage.getByRole("button",{name:/^(Vérifier|Verify)$/}).click();
 const verified=await verifying;
 assert.ok(verified.ok()&&(await verified.json()).state==="verified","Le destinataire n’a pas pu vérifier le code.");
 assert.ok(!(await getProfile(recipientPage,recipe.email)).some(row=>row.id===recipe.tenant),
  "Le rattachement est devenu actif avant la commande d’activation.");

 await ownerPage.reload({waitUntil:"domcontentloaded"});
 await panel.getByRole("button",{name:/^(Activer le rattachement|Activate attachment)$/}).waitFor();
 assert.equal(await panel.locator("code").count(),0);
 await panel.locator("textarea").fill(recipe.reason);
 const activating=observePost(ownerPage,recipe.claim,"activate");
 await panel.getByRole("button",{name:/^(Activer le rattachement|Activate attachment)$/}).click();
 const activated=await activating;
 const accepted=await activated.json();
 assert.ok(activated.ok()&&accepted.state==="activated"&&accepted.organization_id===recipe.tenant&&accepted.invitation_id===id,
  "Activation du rattachement non confirmée.");
 await ownerPage.reload({waitUntil:"domcontentloaded"});
 await statusMessage(ownerPage,positiveActivation).waitFor();
 assert.equal(Date.parse((await currentClaim(ownerPage,id,recipe)).expires_at),Date.parse(endsAt));
 await checkedMembership({...scope,endsAt});
 await assertPartialAccess(scope,"active");
 console.log("ADM04_QA_"+recipe.proof+"_DATED_ACTIVE_F5",recipe.tenant,id,recipient.userId,endsAt);
 console.log("ADM04_QA_"+recipe.proof+"_ACTIVATION_AUDIT_PENDING",recipe.tenant,id,"admin.invitation_claim.activate");
}

async function revokeDatedInvitation(scope,id){
 const {ownerPage,recipientPage,recipient,getProfile,go,observePost,recipe}=scope;
 const proof=await currentClaim(ownerPage,id,recipe);
 assert.equal(proof.state,"activated","L’invitation indiquée n’atteste aucun rattachement activé.");
 assert.ok(Number.isFinite(Date.parse(proof.expires_at)),"L’échéance du reçu n’est pas attestée.");
 await go(ownerPage,recipe.invitations+"?admin_invitation="+id);
 await exactTenant(ownerPage,recipe);
 const invitation=ownerPage.getByRole("dialog");
 await invitation.getByText(recipe.email,{exact:true}).waitFor({timeout:15000});
 if(recipe.proof==="PARTIAL_ORION"){
  const prepared=invitation.locator("dl > div").filter({has:invitation.getByText(/^(Modules préparés|Prepared modules)$/)}).locator("dd");
  assert.match((await prepared.innerText()).trim(),/^(Projets|Projects)$/,"La révocation doit correspondre à l’invitation Projets seul.");
 }
 await checkedMembership({...scope,endsAt:proof.expires_at,allowExpired:true,verifyAccess:recipe.proof!=="PARTIAL_ORION"});
 const drawer=ownerPage.getByRole("dialog");
 await drawer.getByRole("button",{name:/^(Révoquer l’adhésion|Revoke membership)$/}).click();
 const dialog=ownerPage.getByRole("dialog",{name:/^(Révoquer l’adhésion|Revoke membership)$/});
 await dialog.locator("textarea").fill(revokeReason);
 const revoking=observePost(ownerPage,recipe.commands,"revoke_membership");
 await dialog.getByRole("button",{name:/^(Confirmer la révocation|Confirm revocation)$/}).click();
 const revoked=await revoking;
 const receipt=await revoked.json();
 const body=revoked.request().postDataJSON();
 assert.equal(body.tenantId,recipe.tenant);
 assert.equal(body.targetId,recipient.userId);
 assert.ok(revoked.ok()&&receipt.verified===true&&receipt.tenantId===recipe.tenant&&receipt.targetId===recipient.userId,
  "Le reçu de révocation tenant ciblée n’est pas confirmé.");
 await ownerPage.reload({waitUntil:"domcontentloaded"});
 await exactTenant(ownerPage,recipe);
 const history=await ownerPage.request.get(origin+recipe.tenantApi+"/admin/membership-history?user="+encodeURIComponent(recipient.userId),
  {maxRedirects:0,timeout:10000});
 assert.equal(history.status(),200,"L’historique de l’adhésion n’est pas disponible.");
 const trace=await history.json();
 assert.ok(trace.organization_id===recipe.tenant&&trace.user_id===recipient.userId&&
   trace.rows?.[0]?.action==="admin.revoke_membership"&&Number.isFinite(Date.parse(trace.rows[0].occurredAt)),
   "La révocation ne figure pas en tête de l’historique ciblé.");
 await recipientPage.reload({waitUntil:"domcontentloaded"});
 const memberships=await getProfile(recipientPage,recipe.email);
 assert.ok(!memberships.some(row=>row.id===recipe.tenant&&row.status==="active"),"Le périmètre de recette reste actif après F5.");
 assert.ok(keepsHome(memberships,recipe),"L’affiliation d’origine a changé.");
 const denial=await recipientPage.request.get(origin+recipe.tenantApi+"/business?module=projects",{maxRedirects:0,timeout:10000});
 assert.equal(denial.status(),403,"L’accès aux Projets reste actif après révocation.");
 await assertPartialAccess(scope,"revoked");
 console.log("ADM04_QA_"+recipe.proof+"_DATED_REVOKED_AND_AUDITED",recipe.tenant,id,recipient.userId,trace.rows[0].id);
}

export async function runDatedRecipe({browser,ownerPage,ownerMembership,recipient,getProfile,go,getProbe,observePost,mode}){
 const target=mode.scope==="partial"?partial:company;
 const tenantApi="/api/organizations/"+target.slug;
 const administration="/"+target.slug+"/admin";
 const recipe={...target,tenantApi,administration,invitations:administration+"/invitations",commands:tenantApi+"/admin/commands",
  claim:tenantApi+"/admin/invitation-claim"};
 assert.ok(ownerMembership.some(row=>row.id===recipe.tenant&&row.role==="owner"&&row.status==="active"),
  "Le propriétaire AAL2 du tenant de recette n’est pas confirmé.");
 const recipientPage=await browser.newPage({viewport:{width:1440,height:940}});
 await signInSynthetic(recipientPage,recipe.email,recipient);
 const reference=await recipientPage.request.get(origin+"/api/auth/invitation-claim",{maxRedirects:0,timeout:10000});
 assert.equal(reference.status(),200);
 assert.equal((await reference.json()).userId,recipient.userId);
 const baseline=await getProfile(recipientPage,recipe.email);
 assert.ok(keepsHome(baseline,recipe),"Le profil d’origine du destinataire n’est pas confirmé.");
 const scope={ownerPage,recipientPage,recipient,getProfile,getProbe,go,observePost,recipe};
 if(mode.phase==="revoke"){
  await revokeDatedInvitation(scope,mode.invitation);
  return;
 }
 assert.ok(!baseline.some(row=>row.id===recipe.tenant),"Une affiliation existe déjà pour le compte dans ce tenant.");
 await assertPartialAccess(scope,"before");
 await go(ownerPage,administration);
 await exactTenant(ownerPage,recipe);
 const seats=ownerPage.getByRole("columnheader",{name:/^(Licences disponibles|Available seats)/});
 await seats.first().waitFor({timeout:15000});
 const capacity=await seats.first().evaluate(cell=>{
  const index=[...cell.parentElement.children].indexOf(cell);
  const rows=Array.from(cell.closest("table")?.querySelectorAll("tbody tr")??[]);
  return rows.length===1?rows[0].children[index]?.innerText?.trim():null;
 });
 assert.ok(/^\d+$/.test(capacity??"")&&Number(capacity)>0,"La société n’a aucun siège disponible confirmé.");
 if(mode.phase==="before"){
  await go(ownerPage,recipe.invitations);
  await exactTenant(ownerPage,recipe);
  if(recipe.proof==="PARTIAL_ORION")await assertInvitationAvailable(ownerPage,recipe);
  await ownerPage.getByRole("button",{name:/^(Préparer une invitation|Prepare an invitation)$/i}).click();
  const dialog=ownerPage.getByRole("dialog");
  for(const key of recipe.modules)assert.ok(await dialog.getByRole("checkbox",{name:fullModuleLabels[key]}).isEnabled());
  assert.equal(await dialog.locator('input[type="datetime-local"]').count(),1,"La préparation datée n’est pas active sur ce build.");
  console.log("ADM04_QA_"+recipe.proof+"_DATED_PREFLIGHT",recipe.tenant,recipient.userId);
  return;
 }
 await runDatedInvitation(scope);
}
