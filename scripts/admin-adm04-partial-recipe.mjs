import assert from "node:assert/strict";

export const partialRecipientEmail="asteria-industries.writer@demo360.example.test";
export const partialHomeTenant="d3600000-0000-4000-8001-000000000000";
export const partialTargetTenant="d3600000-0000-4000-8003-000000000000";
const targetReference="orion-freelance";
const unrelatedReference="nexa-conseil";
const contextPath="/api/ui-context?reference="+targetReference;

export async function verifyPartialInvitationAccess({phase, ownerGet, recipientGet, getRecipientMemberships, reloadRecipient}) {
 assert.ok(["before","active","revoked"].includes(phase),"Phase de recette partielle inconnue.");
 const owner=await ownerGet(contextPath);
 assert.equal(owner.status,200,"Le contrôle indépendant de la licence ORION n’est pas disponible.");
 assert.ok(owner.data?.canAdmin===true&&Array.isArray(owner.data.allowedModules)&&owner.data.allowedModules.includes("projects")&&
  owner.data.allowedModules.includes("finance"),"Le propriétaire ne confirme pas Projets et Finance dans le même tenant.");
 const active=phase==="active";
 for(let attempt=1;attempt<=2;attempt++){
  const memberships=await getRecipientMemberships();
  assert.ok(memberships.some(row=>row.id===partialHomeTenant&&row.role==="member"&&row.status==="active"),
   "L’adhésion d’origine ASTERIA a changé.");
  const target=memberships.find(row=>row.id===partialTargetTenant);
  if(active)assert.ok(target?.role==="member"&&target.status==="active","Le membre synthétique ORION n’est pas actif.");
  else if(phase==="before")assert.ok(!target,"Une affiliation ORION existe déjà pour ce compte.");
  else assert.ok(target?.status!=="active","L’accès ORION reste actif après révocation.");

  const [context,projects,finance,other]=await Promise.all([
   active?recipientGet(contextPath):Promise.resolve(null),
   recipientGet("/api/organizations/"+targetReference+"/business?module=projects"),
   recipientGet("/api/organizations/"+targetReference+"/finance/authority?scope=billing&action=read"),
   recipientGet("/api/organizations/"+unrelatedReference+"/business?module=projects"),
  ]);
  if(active){
   assert.equal(context.status,200,"Le contexte ORION n’est pas disponible après rattachement.");
   assert.deepEqual(context.data?.allowedModules,["projects"],"La navigation expose un périmètre différent de Projets seul.");
   assert.equal(context.data?.canAdmin,false,"Le rattachement ne doit pas accorder l’administration.");
  }
  assert.equal(projects.status,active?200:403,"La lecture réelle du registre Projets ne correspond pas à la phase de recette.");
  assert.equal(finance.status,403,"Facturation doit être refusée au destinataire dans ORION.");
  assert.equal(other.status,403,"Le tenant NEXA doit rester inaccessible au destinataire.");
  if(attempt===1)await reloadRecipient();
 }
}
