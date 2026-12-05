import { createHash } from 'node:crypto';
import type { createClient } from "../../supabase/server";
import type { AdminContext, AdminSection } from "../../admin/adminContext";
import { parsePlatformOrganizationRegistryPage,type PlatformOrganizationLookup } from "../../admin/platformOrganizationLookup.ts";
import { parseAdminPlatformFeatureCatalogue,type AdminPlatformFeature } from "../../admin/adminPlatformFeatureCatalogue.ts";
import { parseAdminPlatformAuditPage } from "../../admin/adminPlatformAudit.ts";
import { adminInvitationOpenWindow } from "../../admin/adminInvitationGovernance.ts";
import type { AdminUserAccessSources, AdminUserExplicitRule, AdminUserRolePermission } from "../../admin/adminUserAccessScope";
import type { CommercialCatalogue } from "../../subscription/commercial";
import { fetchCanonicalSubscription } from "../../subscription/canonicalSubscription.ts";
import preparedCatalogue from "../../subscription/prepared-catalogue.json" with {type:"json"};
import { ModuleRegistry } from "../../v18-core/index.ts";
import { domainLabel } from "../../p6-ui/domainLabels.ts";
import { readManualLicenceOrganization } from "../../subscription/manualDemoLicence.ts";

export type AdminRow = { id:string; organization_id?:string|null; organization?:string; [key:string]:unknown };
export type AdminProductOptions = {
 organizations:Array<{id:string;name:string}>;
 modules:Array<{key:string;label:string}>;
 projects:Array<{id:string;organization_id:string;name:string}>;
 grants:Array<{id:string;organization_id:string;user_id:string;scope_id:string|null;effect:string;starts_at:string|null;ends_at:string|null;revoked_at:string|null}>;
 tenantUserAccess?: AdminUserAccessSources;
 auditDelegations?: Array<{id:string;user_id:string;ends_at:string|null}>;
 accounts:Array<{id:string;full_name:string;email:string;memberships:Array<{organization_id:string;organization:string;role:string;status:string;module_keys:string[]}>}>;
};
type ReadDb = Awaited<ReturnType<typeof createClient>>;
type Source = {table:string;select:string;tenantColumn?:string};
const sources: Partial<Record<AdminSection,Source>> = {
 identities:{table:"hr_employees",select:"id,organization_id,user_id,employee_number,first_name,last_name,professional_email,employment_status,is_active"},
 invitations:{table:"admin_user_invitations",select:"id,organization_id,email,first_name,last_name,intended_role,module_keys,status,created_at,invited_user_id,sent_at,accepted_at,revoked_at,expires_at"},
 subscriptions:{table:"platform_subscriptions",select:"id,organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,ends_at,cancel_at_period_end,is_current,platform_plan_versions(version,currency,price_monthly,price_annual,included_seats,trial_days,benefits,entitlements,quotas,platform_plans(name,code))"},
 seats:{table:"canonical_tenant_seats",select:"organization_id,plan_code,seats_limit,seats_reserved,seats_used,seats_available"},
 plans:{table:"platform_plan_versions",select:"id,plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,benefits,entitlements,quotas,effective_from,effective_to,platform_plans(name,code,featured,quote_only)",tenantColumn:""},
 // Do not serialize arbitrary historical metadata with a scoped audit projection.
 audit:{table:"canonical_audit_events",select:"id,actor_user_id,organization_id,action_key,target_type,target_id,result,occurred_at,authority_source:metadata->>authority_source,reason:metadata->>reason"},
 privacy:{table:"account_privacy_requests",select:"id,organization_id,user_id,request_type,status,created_at"},
};

export function assertAdminReadScope(context:AdminContext) {
 if(context.scope === "tenant" && context.activeTenantId && context.tenantName)return;
 if(context.scope === "platform" && !context.activeTenantId && context.authoritySource === "platform_superadmin")return;
 throw new Error("TENANT_DENIED");
}

/** Defence in depth only; SQL/RPC requests are already tenant-bounded BEFORE execution. */
export function assertTenantProjection(context:AdminContext,rows:AdminRow[]) {
 if(context.scope !== "tenant")return;
 for(const row of rows){
  if(row.organization_id != null && row.organization_id !== context.activeTenantId)throw new Error("TENANT_DENIED");
  if(row.organization != null && row.organization !== context.tenantName)throw new Error("TENANT_DENIED");
  if(Array.isArray(row.memberships))for(const membership of row.memberships){
   if(membership.organization_id !== context.activeTenantId || membership.organization !== context.tenantName)throw new Error("TENANT_DENIED");
  }
 }
}

export async function readAdminModel(db:ReadDb,context:AdminContext,section:AdminSection,page=0,organizationLookup?:PlatformOrganizationLookup) {
 assertAdminReadScope(context);
 if(context.scope === "tenant" && ["organizations","plans","integrations"].includes(section))throw new Error("ROLE_DENIED");
 const pageSize=50;
 const base={scope:context.scope,activeTenantId:context.activeTenantId,total:0,pageSize,page,limited:false,unavailable:null as string|null,commercial:null as CommercialCatalogue|null,commercialState:'UNAVAILABLE' as 'PREPARED'|'LIVE'|'UNAVAILABLE',priceGuarantees:[] as AdminRow[],commercialEligibilities:[] as AdminRow[],commercialDiscounts:[] as AdminRow[],licenseRows:[] as AdminRow[],platformFeatures:null as AdminPlatformFeature[]|null};
 if(section==="organizations"){
  const lookup=organizationLookup??{state:"none"};
  if(lookup.state==="invalid")return {...base,rows:[] as AdminRow[]};
  const offset=page*pageSize;
  const unavailable={...base,rows:[] as AdminRow[],unavailable:"La lecture du registre des entreprises est indisponible."};
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return unavailable;
  const filter=lookup.state==="search"?lookup:null;
  const loadRegistry=(field:string|null)=>db.rpc("p6_admin_platform_organization_registry" as never,{
   p_offset:offset,p_field:field,p_query:filter?.value??null,
  } as never);
  let receipt=await loadRegistry(filter?`registry_${filter.field}`:"registry");
  // The older function rejects registry selectors after its authorization checks.
  const organizationRegistryPartial=receipt.error?.code==="22023"&&receipt.error.message==="VALIDATION_ERROR";
  if(organizationRegistryPartial)receipt=await loadRegistry(filter?.field??null);
  if(receipt.error)return unavailable;
  const projection=parsePlatformOrganizationRegistryPage(receipt.data,offset,lookup);
  if(!projection)return unavailable;
  const rows:AdminRow[]=projection.rows;
  return {...base,rows,total:projection.total,limited:projection.total>pageSize,organizationRegistryPartial};
 }
 const commercial=async()=>{
  const result=await db.rpc("p6_subscription_foundation" as never,{p_scope:context.scope,p_tenant:context.activeTenantId} as never);
  // Only a missing pre-GO RPC permits an EXPLICIT prepared catalogue, generated from the local SQL.
  // Never substitute prepared data for a denied/broken live source; it contains no tenant metadata.
  if(result.error){
   if(result.error.code==='PGRST202'){
    const query=db.from("canonical_tenant_seats").select("organization_id,plan_code,seats_limit,seats_used,seats_reserved");
    const technical=await (context.scope==='tenant'?query.eq("organization_id",context.activeTenantId!):query);
    if(technical.error)return {commercial:preparedCatalogue as CommercialCatalogue,commercialState:'PREPARED' as const,priceGuarantees:[] as AdminRow[],commercialEligibilities:[] as AdminRow[],commercialDiscounts:[] as AdminRow[],licenseRows:[] as AdminRow[]};
    const rows=(technical.data??[]) as unknown as AdminRow[];assertTenantProjection(context,rows);
    const licenses=rows.map(t=>({id:String(t.organization_id),organization_id:t.organization_id,licensed_seats:t.plan_code==='solo'?1:null,used_seats:t.seats_used,reserved_seats:t.seats_reserved,available_seats:t.plan_code==='solo'?1-Number(t.seats_used)-Number(t.seats_reserved):null,technical_limit:t.seats_limit}));
    return {commercial:preparedCatalogue as CommercialCatalogue,commercialState:'PREPARED' as const,priceGuarantees:[] as AdminRow[],commercialEligibilities:[] as AdminRow[],commercialDiscounts:[] as AdminRow[],licenseRows:licenses};
   }
   return {commercial:null,commercialState:'UNAVAILABLE' as const,priceGuarantees:[] as AdminRow[],commercialEligibilities:[] as AdminRow[],commercialDiscounts:[] as AdminRow[],licenseRows:[] as AdminRow[]};
  }
  const value=result.data as unknown as {scope:string;activeTenantId:string|null;commercial:CommercialCatalogue;subscriptions:AdminRow[];guarantees:AdminRow[];eligibilities:AdminRow[];discounts:AdminRow[];changes:AdminRow[];licenses:AdminRow[]};
  if(value.scope!==context.scope||value.activeTenantId!==context.activeTenantId)throw Error('TENANT_DENIED');
  assertTenantProjection(context,[...value.subscriptions,...value.guarantees,...value.eligibilities,...value.changes,...(value.licenses??[])]);
  if(context.scope==='tenant'&&value.discounts.length)throw Error('TENANT_DENIED');
  return {commercial:value.commercial,commercialState:'LIVE' as const,priceGuarantees:value.guarantees,commercialEligibilities:value.eligibilities.map(e=>({...e,organization:names.get(String(e.organization_id))??'Organisation non disponible'})),commercialDiscounts:context.scope==='platform'?value.discounts:[],licenseRows:value.licenses??[]};
 };
 const orgQuery=db.from("organizations").select("id,name,slug").order("name");
 const organizations=await (context.scope === "tenant" ? orgQuery.eq("id",context.activeTenantId!) : orgQuery);
 if(organizations.error)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
 const orgs=organizations.data ?? [];
 if(context.scope === "tenant" && orgs.some(o=>o.id !== context.activeTenantId))throw new Error("TENANT_DENIED");
 const names=new Map(orgs.map(o=>[o.id,o.name]));
 const resolvePlatformOrganizationLabels=async(rows:readonly AdminRow[])=>{
  const missing=[...new Set(rows.flatMap(row=>typeof row.organization_id==='string'&&!names.has(row.organization_id)?[row.organization_id]:[]))];
  // Resolve only exact IDs already covered by the authorized platform page.
  for(let offset=0;offset<missing.length;offset+=8){
   const labels=await Promise.allSettled(missing.slice(offset,offset+8).map(id=>readManualLicenceOrganization(id,(field,reference)=>
    db.rpc('p6_admin_platform_organization_registry' as never,{p_offset:0,p_field:field,p_query:reference} as never))));
   for(const label of labels)if(label.status==='fulfilled'&&label.value)names.set(label.value.id,label.value.name);
  }
 };
 const resolveAuditActors=async<T extends AdminRow>(rows:T[])=>{
  const actors=[...new Set(rows.map(row=>String(row.actor_user_id??"")))].filter(Boolean);
  if(!actors.length)return rows;
  const profiles=await db.from("profiles").select("id,full_name").in("id",actors);
  const labels=new Map((profiles.data??[]).map(profile=>[profile.id,profile.full_name]));
  return rows.map(row=>({...row,actor_name:labels.get(String(row.actor_user_id))??"Identité de l’acteur non disponible"}));
 };
 if(section==="audit"&&context.scope==="platform"){
  const offset=page*pageSize;
  const unavailable={...base,rows:[] as AdminRow[],unavailable:"Le journal d’audit plateforme ne peut pas être chargé. Actualisez ou contactez votre administrateur."};
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return unavailable;
  const result=await db.rpc("p6_admin_platform_audit" as never,{p_offset:offset} as never);
  const audit=result.error?null:parseAdminPlatformAuditPage(result.data,offset,pageSize);
  if(!audit)return unavailable;
  await resolvePlatformOrganizationLabels(audit.rows);
  const rows:AdminRow[]=await resolveAuditActors(audit.rows.map(row=>({
   ...row,organization:row.organization_id?names.get(row.organization_id)??row.after_name??row.organization_id:"P6ONE",
  })));
  return {...base,rows,total:audit.total,limited:audit.total>pageSize};
 }
 const productOptions=async (accountsSeed?:AdminRow[]):Promise<AdminProductOptions>=>{
  let projectsQuery=db.from("project_projects").select("id,organization_id,name").order("name");
  let grantsQuery=db.from("canonical_access_grants").select("id,organization_id,user_id,scope_id,effect,starts_at,ends_at,revoked_at").eq("module_key","projects").eq("permission_key","READ").eq("scope_key","project");
  if(context.scope === "tenant"){
   projectsQuery=projectsQuery.eq("organization_id",context.activeTenantId!);
   grantsQuery=grantsQuery.eq("organization_id",context.activeTenantId!);
  }
  const people=accountsSeed ? {data:{rows:accountsSeed},error:null} : await db.rpc("p6_admin_people" as never,{p_scope:context.scope,p_tenant:context.activeTenantId,p_offset:0} as never);
  const [modulesResult,projectsResult,grantsResult]=await Promise.all([
   db.from("canonical_module_registry").select("module_key,fr_label,navigation_order").eq("active",true).order("navigation_order"),
   projectsQuery,
   grantsQuery,
  ]);
  if(people.error || modulesResult.error || projectsResult.error || grantsResult.error)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  const payload=people.data as unknown as {rows?:AdminRow[]}|null;
  const accountRows=payload?.rows ?? [];
  assertTenantProjection(context,accountRows);

  let tenantUserAccess: AdminUserAccessSources | undefined;
  if(section==="users" && context.scope==="tenant" && accountRows.length>0){
   const tenant=context.activeTenantId!;
   const accountIds=accountRows.map(row=>row.id);
   const result=await db.rpc("p6_admin_access_sources" as never, {p_tenant:tenant,p_recipients:accountIds} as never);
   const payload=result.data as unknown as {
    organization_id?:string;
    rules?:AdminUserExplicitRule[];
    role_permissions?:AdminUserRolePermission[];
   }|null;
   if(result.error) {
    tenantUserAccess={rules:null,rolePermissions:null,truncated:false};
   } else {
    const accounts=new Set(accountIds);
    if(payload?.organization_id!==tenant || !Array.isArray(payload.rules) || !Array.isArray(payload.role_permissions)
      || payload.rules.some(rule=>rule?.organization_id!==tenant || !accounts.has(rule.user_id)))throw new Error("TENANT_DENIED");
    const maxRules=250;
    const maxPermissions=1000;
    tenantUserAccess={
     rules:payload.rules.slice(0,maxRules),
     rolePermissions:payload.role_permissions.slice(0,maxPermissions),
     truncated:payload.rules.length>maxRules || payload.role_permissions.length>maxPermissions,
    };
   }
  }
  let auditDelegations: AdminProductOptions['auditDelegations'];
  if(context.scope==="tenant" && context.canManageAuditDelegations && accountRows.length>0){

   const scoped=await db.rpc("p6_admin_audit_delegation_management" as never,{
     p_tenant:context.activeTenantId,p_recipients:accountRows.map(row=>row.id),
   } as never);
   const payload=scoped.data as unknown as {organization_id?:string;rows?:AdminProductOptions['auditDelegations']}|null;
   if(!scoped.error && payload?.organization_id===context.activeTenantId && Array.isArray(payload?.rows)) auditDelegations=payload.rows;
  }
  const enabledModules=context.scope === "tenant" ? new Set(context.entitlements.filter(key=>key.startsWith("module.")).map(key=>key.slice(7))) : null;
  const catalogue=modulesResult.data ?? [];
  let modules: {module_key:string;fr_label:string}[]=catalogue.filter(module=>!enabledModules || enabledModules.has(module.module_key));
  if(section==="invitations" && context.scope==="tenant" && context.activeTenantId &&
     context.invitationActions?.includes("create_invitation")){
   const tenant=context.activeTenantId;
   // The canonical tenant registry may be hidden by RLS. Registry keys only
   // nominate choices; a live tenant SHARE decision must approve every option.
   let candidates=catalogue.length?catalogue:ModuleRegistry.map(module_key=>({module_key,fr_label:domainLabel(module_key)}));
   if(context.actorPlatformRole==="platform_superadmin"){
    // Founder's internal SHARE authority does not establish a right to offer a module from the subscription.
    const subscription=await fetchCanonicalSubscription(db,tenant);
    const now=Date.now();
    const effective=subscription.subscriptionId&&subscription.planVersionId
     && ["active","trialing"].includes(subscription.status)
     && subscription.activatedAt!==null&&Date.parse(subscription.activatedAt)<=now
     && (subscription.expiresAt===null||Date.parse(subscription.expiresAt)>now);
    if(effective&&!Array.isArray(subscription.entitlementSet))throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
    const entitledKeys=new Set(effective?subscription.entitlementSet as string[]:[]);
    candidates=candidates.filter(module=>entitledKeys.has("module."+module.module_key));
   }
   const decisions=await Promise.all(candidates.map(module=>db.rpc("p6one_authorize" as never,{
    p_organization_id:tenant,p_module_key:module.module_key,p_permission_key:"SHARE",
    p_scope_key:"tenant",p_scope_id:null,
   } as never)));
   if(decisions.some(decision=>decision.error || typeof decision.data!=="boolean"))throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
   modules=candidates.filter((_,index)=>decisions[index].data===true);
  }
  return {
   organizations:orgs.map(org=>({id:org.id,name:org.name})),
   modules:modules.map(module=>({key:module.module_key,label:module.fr_label})),
   projects:(projectsResult.data ?? []) as Array<{id:string;organization_id:string;name:string}>,
   grants:(grantsResult.data ?? []) as AdminProductOptions['grants'],
   auditDelegations,
   tenantUserAccess,
   accounts:accountRows.map(row=>({id:row.id,full_name:String(row.full_name ?? "Non renseigné"),email:String(row.email ?? "Non renseigné"),memberships:(row.memberships as AdminProductOptions["accounts"][number]["memberships"]|undefined) ?? []})),
  };
 };
 if(section === "settings"){
  const rows:AdminRow[]=orgs.map(o=>({...o,organization:o.name,organization_id:o.id}));
  return {...base,rows,total:orgs.length};
 }
 if(["users","sessions","security","alerts"].includes(section)){
  const result=await db.rpc((section === "sessions" ? "p6_admin_sessions" : "p6_admin_people") as never,{p_scope:context.scope,p_tenant:context.activeTenantId,p_offset:page*pageSize} as never);
  if(result.error)return {...base,rows:[] as AdminRow[],unavailable:result.error.code === "PGRST202" ? "L’annuaire sécurisé n’est pas disponible. Contactez l’administrateur de la plateforme." : "La lecture sécurisée n’a pas pu être confirmée. Actualisez ou contactez votre administrateur."};
  const payload=result.data as unknown as {rows:AdminRow[];total?:number};
  if(!Array.isArray(payload?.rows))throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
  assertTenantProjection(context,payload.rows);
  if(section === "sessions"){
   const people=await db.rpc("p6_admin_people" as never,{p_scope:context.scope,p_tenant:context.activeTenantId,p_offset:0} as never);
   const identities=people.error?null:people.data as unknown as {rows?:AdminRow[]}|null;
   const identityRows=Array.isArray(identities?.rows)?identities.rows:[];
   assertTenantProjection(context,identityRows);
   const accounts=new Map(identityRows.map(row=>[row.id,typeof row.full_name==='string'?row.full_name:null]));
   const rows=payload.rows.map<AdminRow>(row=>({
    id:createHash('sha256').update(JSON.stringify(['admin-session',context.scope,context.activeTenantId,row.id])).digest('hex'),
    organization_id:row.organization_id,organization:row.organization,
    account_name:accounts.get(String(row.user_id))??null,
    created_at:row.created_at,updated_at:row.updated_at,aal:row.aal,
   }));
   return {...base,rows,total:payload.total ?? rows.length,limited:(payload.total ?? 0)>pageSize};
  }
  if(section === "alerts"){
   const rows=payload.rows.filter(row=>["suspended","revoked"].includes(String(row.status)) || /(^|, )(owner|admin|tenant_owner|tenant_admin|Platform Superadmin)(,|$)/.test(String(row.role)) && row.mfa===false).map<AdminRow>(row=>({...row,attention:["suspended","revoked"].includes(String(row.status)) ? "Appartenance ou compte désactivé — vérifier les accès attendus" : "Compte privilégié sans facteur MFA vérifié",priority:["suspended","revoked"].includes(String(row.status)) ? "À examiner" : "Sécurité renforcée recommandée"}));
   return {...base,rows,total:payload.total ?? payload.rows.length,limited:(payload.total ?? 0)>pageSize};
  }
  if(section === "users")return {...base,rows:payload.rows,total:payload.total ?? payload.rows.length,limited:(payload.total ?? 0)>pageSize,productOptions:await productOptions(payload.rows)};
  return {...base,rows:payload.rows,total:payload.total ?? payload.rows.length,limited:(payload.total ?? 0)>pageSize};
 }
 if(section === "integrations")return {...base,rows:[] as AdminRow[],unavailable:"Aucune intégration plateforme configurée dans ce périmètre. Stripe, Resend et déploiements restent hors de ce lot."};
 const readRows=async (source:Source,currentOnly=false) => {
  let query=db.from(source.table as never).select(source.select,{count:"exact"});
  if(context.scope === "tenant")query=query.eq(source.tenantColumn || "organization_id",context.activeTenantId!);
  if(currentOnly)query=query.eq("is_current",true);
  const result=await query.order(source.table === "canonical_audit_events" ? "occurred_at" : source.table === "canonical_tenant_seats" ? "organization_id" : "id",{ascending:source.table !== "canonical_audit_events"}).range(page*pageSize,(page+1)*pageSize-1);
  if(result.error)return {...base,rows:[] as AdminRow[],unavailable:"La source de données n’est pas disponible. Actualisez ou contactez votre administrateur. Aucune donnée de substitution n’est affichée."};
  const observedAt=Date.now();
  let rows:AdminRow[]=(result.data as unknown as AdminRow[] ?? []).map(row=>{
   const version=row.platform_plan_versions as {version?:number;currency?:string;price_monthly?:number|null;price_annual?:number|null;included_seats?:number;trial_days?:number;benefits?:unknown;entitlements?:unknown;quotas?:unknown;platform_plans?:{name?:string;code?:string}}|undefined;
   const plan=(row.platform_plans ?? version?.platform_plans) as {name?:string;code?:string;featured?:boolean;quote_only?:boolean}|undefined;
   const {platform_plan_versions:unusedVersion,platform_plans:unusedPlan,...projected}=row;void unusedVersion;void unusedPlan;
   const invitationWindow=source.table==="admin_user_invitations"?adminInvitationOpenWindow(row,observedAt):null;
   return {...projected,id:String(row.id ?? row.user_id ?? row.organization_id),organization:names.get(String(row.organization_id ?? "")) ?? context.tenantName ?? "Non disponible",...(plan ? {plan_name:plan.name,plan_code:plan.code,recommended:plan.featured,quote_only:plan.quote_only} : {}),...(version ? {plan_version:version.version,currency:version.currency,price_monthly:version.price_monthly,price_annual:version.price_annual,included_seats:version.included_seats,trial_days:version.trial_days,benefits:version.benefits,entitlements:version.entitlements,quotas:version.quotas} : {}),...(source.table === "admin_user_invitations" ? {invitation_window:invitationWindow,delivery_state:row.revoked_at ? "CANCELLED" : row.sent_at ? "SENT" : invitationWindow==="open" ? "READY_TO_SEND" : "UNAVAILABLE"} : {})};
  });
  assertTenantProjection(context,rows);
  if(source.table === "canonical_audit_events")rows=await resolveAuditActors(rows);
  return {...base,rows,total:result.count ?? rows.length,limited:(result.count ?? 0)>pageSize};
 };
 if(["overview","analytics"].includes(section)){
  const count=async (table:string,status?:string,currentOnly=false) => {
   let query=db.from(table as never).select("organization_id",{count:"exact",head:true});
   if(context.scope === "tenant")query=query.eq("organization_id",context.activeTenantId!);
   if(status)query=query.eq("status",status);
   if(currentOnly)query=query.eq("is_current",true);
   const result=await query;
   return result.error ? null : result.count;
  };
  const [activeMembers,subscriptions,grants,pendingInvitations,seats]=await Promise.all([
   count("organization_members","active"),count("platform_subscriptions","active",true),
   context.scope === "platform" ? count("canonical_access_grants") : Promise.resolve(null),
   context.scope === "tenant" ? count("admin_user_invitations","pending") : Promise.resolve(null),
   section === "overview" ? readRows(sources.seats!) : Promise.resolve({...base,rows:[] as AdminRow[]}),
  ]);
  const rawSeatsUsed=section === "overview" && !seats.unavailable && !seats.limited && seats.rows.length === 1
   ? seats.rows[0].seats_used : null;
  const parsedSeatsUsed=typeof rawSeatsUsed === "number" || typeof rawSeatsUsed === "string" && /^[0-9]+$/.test(rawSeatsUsed)
   ? Number(rawSeatsUsed) : NaN;
  const seatsUsed=Number.isSafeInteger(parsedSeatsUsed) && parsedSeatsUsed >= 0 ? parsedSeatsUsed : null;
  const metrics=context.scope === "platform"
   ? {organizations:orgs.length,activeMembers,subscriptions,grants}
   : {activeMembers,seatsUsed,pendingInvitations,securityAlerts:null};
  return {...seats,metrics};
 }
 if(section === "help")return {...base,rows:[] as AdminRow[]};
 const source=sources[section];
 if(!source)throw new Error("SOURCE_OF_TRUTH_UNAVAILABLE");
 const [table,commercialModel,catalogue]=await Promise.all([
  readRows(source,section === "subscriptions"),
  ['plans','subscriptions'].includes(section)?commercial():Promise.resolve(null),
  section==="plans"&&context.scope==="platform"?db.rpc("p6_admin_feature_catalog" as never):Promise.resolve(null),
 ]);
 const platformFeatures=catalogue&&!catalogue.error?parseAdminPlatformFeatureCatalogue(catalogue.data):null;
 const model=commercialModel?{...table,...commercialModel,platformFeatures}:{...table,platformFeatures};
 if(["identities","invitations","privacy"].includes(section))return {...model,productOptions:await productOptions()};
 if(section === "subscriptions" && context.scope === "platform"){
  const choicesQuery=db.from("platform_plan_versions").select("id,version,included_seats,platform_plans(name,status)").is("effective_to",null).lte("effective_from",new Date().toISOString()).order("version",{ascending:false});
  const [choices]=await Promise.all([choicesQuery,resolvePlatformOrganizationLabels(model.rows)]);
  const planChoices=(choices.data as unknown as Array<{id:string;version:number;included_seats:number|null;platform_plans:{name:string;status:string}}> ?? []).filter(choice=>choice.platform_plans?.status === "active"&&!model.commercial?.plans.some(p=>p.id===choice.id&&p.pricing.status!=='ACTIVE')).map(choice=>({id:choice.id,name:choice.platform_plans.name,version:choice.version,includedSeats:choice.included_seats}));
  const rows=model.rows.map<AdminRow>(row=>{
   const name=names.get(String(row.organization_id??""));
   return name?{...row,organization:name}:row;
  });
  return {...model,rows,planChoices};
 }
 return model;
}
