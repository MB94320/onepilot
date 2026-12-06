import {isProjectObjectScope,type ProjectObjectScope} from "../projects/projectObjectConsultation.ts";

export const ADMIN_ACCESS_DELEGATION_ACTIONS = [
 "create_access_delegation", "extend_access_delegation", "shorten_access_delegation",
 "suspend_access_delegation", "reactivate_access_delegation", "revoke_access_delegation",
] as const;
export type AdminAccessDelegationAction = (typeof ADMIN_ACCESS_DELEGATION_ACTIONS)[number];
export type AdminAccessDelegationOption = {module_key:string;permission_key:string;scope_key:string};
export type AdminProjectDelegationOffer = AdminAccessDelegationOption & {max_ends_at:string|null};
export const FINANCE_MARGINS_DELEGATION_SCOPE = "finance.margins";
export type AdminProjectDelegationScope = typeof FINANCE_MARGINS_DELEGATION_SCOPE | "project" | "projects.planning" | "projects.governance" | "resources.staffing" | "resources.absences";
export const PILOTAGE_ACCESS_SHARING_SCOPE = "pilotage.access_sharing";
export const FINANCE_OVERVIEW_DELEGATION_SCOPE = "finance.overview";
export const FINANCE_EXPENSES_DELEGATION_SCOPE = "finance.expenses";
export const FINANCE_CASH_DELEGATION_SCOPE = "finance.cash";
export const FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE = "finance.operating_statement";
export const MANAGER_TEAM_VALIDATION_SCOPE = "team";
export type AdminTenantDelegationScope = typeof PILOTAGE_ACCESS_SHARING_SCOPE | typeof FINANCE_OVERVIEW_DELEGATION_SCOPE | typeof FINANCE_EXPENSES_DELEGATION_SCOPE | typeof FINANCE_CASH_DELEGATION_SCOPE | typeof FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE;
export function isAdminTenantDelegationScope(value:unknown):value is AdminTenantDelegationScope{
 return value===PILOTAGE_ACCESS_SHARING_SCOPE||value===FINANCE_OVERVIEW_DELEGATION_SCOPE||value===FINANCE_EXPENSES_DELEGATION_SCOPE||value===FINANCE_CASH_DELEGATION_SCOPE||value===FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE;
}
export const PUBLISHED_ORDER_DELEGATION_SCOPE = "contract";
export const FINANCE_VISA_DELEGATION_SCOPE = "finance.billing";
export type AdminBusinessObjectDelegationScope = typeof FINANCE_VISA_DELEGATION_SCOPE | "contract" | "client" | "supplier" | "document" | ProjectObjectScope;
export function isAdminBusinessObjectDelegationScope(value:unknown):value is AdminBusinessObjectDelegationScope {
 return value===FINANCE_VISA_DELEGATION_SCOPE||value===PUBLISHED_ORDER_DELEGATION_SCOPE||value==="client"||value==="supplier"||value==="document"||isProjectObjectScope(value);
}
export type AdminAccessDelegationRule = AdminAccessDelegationOption & {
 id:string; organization_id:string; user_id:string; scope_id:string;
 starts_at:string; ends_at:string|null; revoked_at:string|null;
 suspension?:{suspended_at:string;original_ends_at:string|null};
};

const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_PATTERN=/^[a-z][a-z0-9_.-]{0,62}$/i;
const TIMESTAMP_PATTERN=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
const uuid=(value:unknown):value is string=>typeof value==="string"&&UUID_PATTERN.test(value);
export const adminDelegationObjectId=uuid;
export function publishedOrderDelegationObject(input:string,tenantReference:string){
 const value=input.trim();
 if(uuid(value))return value.toLowerCase();
 try {
  const url=new URL(value,"https://p6one.invalid");
  const segments=url.pathname.split("/");
  if((url.protocol==="https:"||url.protocol==="http:")&&segments.length===4
   &&decodeURIComponent(segments[1])===tenantReference&&segments[2]==="commandes-consultation"&&uuid(segments[3]))
   return segments[3].toLowerCase();
 } catch {
  return "";
 }
 return "";
}
const key=(value:unknown):value is string=>typeof value==="string"&&KEY_PATTERN.test(value);
export const adminAccessDelegationTimestamp=(value:unknown):value is string=>typeof value==="string"&&TIMESTAMP_PATTERN.test(value)&&Number.isFinite(Date.parse(value));
export const sameDelegationOption=(a:AdminAccessDelegationOption,b:AdminAccessDelegationOption)=>
 a.module_key===b.module_key&&a.permission_key===b.permission_key&&a.scope_key===b.scope_key;

function isTimedProjectDelegationScope(value:unknown){
 return value==="resources.staffing"||value==="resources.absences"||value===FINANCE_MARGINS_DELEGATION_SCOPE;
}

export function isAdminProjectDelegationScope(value:unknown):value is AdminProjectDelegationScope{
 return value==="project"||value==="projects.planning"||value==="projects.governance"||isTimedProjectDelegationScope(value);
}

export function isAdminProjectDelegationOption(value:AdminAccessDelegationOption){
 if(value.scope_key==="projects.planning")return value.module_key==="projects"&&value.permission_key==="READ";
 if(value.scope_key===FINANCE_MARGINS_DELEGATION_SCOPE)return value.module_key==="finance"&&["READ","WRITE","APPROVE"].includes(value.permission_key);
 if(isTimedProjectDelegationScope(value.scope_key))return value.module_key==="resources"&&value.permission_key==="READ";
 if(value.scope_key==="projects.governance")return value.module_key==="projects"&&
  (value.permission_key==="WRITE"||value.permission_key==="APPROVE");
 if(value.scope_key!=="project")return false;
 return value.permission_key==="READ"&&(value.module_key==="projects"||value.module_key==="finance")||
   value.permission_key==="APPROVE"&&value.module_key==="projects";
}
export function isAdminPilotageDelegationOption(value:AdminAccessDelegationOption){
 return value.module_key==="pilotage"&&value.permission_key==="READ"&&value.scope_key===PILOTAGE_ACCESS_SHARING_SCOPE;
}
export function isAdminFinanceOverviewDelegationOption(value:AdminAccessDelegationOption){
 return value.module_key==="finance"&&value.permission_key==="READ"&&value.scope_key===FINANCE_OVERVIEW_DELEGATION_SCOPE;
}
export function isAdminTenantDelegationOption(value:AdminAccessDelegationOption){
 return isAdminPilotageDelegationOption(value)||isAdminFinanceOverviewDelegationOption(value)||
  value.module_key==="finance"&&(
   value.scope_key===FINANCE_EXPENSES_DELEGATION_SCOPE&&["READ","WRITE","VALIDATE"].includes(value.permission_key)
   ||value.scope_key===FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE&&["READ","WRITE"].includes(value.permission_key)
   ||value.scope_key===FINANCE_CASH_DELEGATION_SCOPE&&value.permission_key==="WRITE");
}
export function isAdminPublishedOrderDelegationOption(value:AdminAccessDelegationOption){
 return value.module_key==="commerce"&&value.permission_key==="READ"&&value.scope_key===PUBLISHED_ORDER_DELEGATION_SCOPE;
}

export function isAdminBusinessObjectDelegationOption(value:AdminAccessDelegationOption){
 if(value.scope_key===FINANCE_VISA_DELEGATION_SCOPE)return value.module_key==="finance"&&value.permission_key==="APPROVE";
 if(value.scope_key==="document")return (value.module_key==="documents"&&["EXPORT","APPROVE"].includes(value.permission_key))
  ||(value.module_key==="finance"&&value.permission_key==="READ");
 return value.permission_key==="READ"&&isAdminBusinessObjectDelegationScope(value.scope_key)
  &&value.module_key===(isProjectObjectScope(value.scope_key)?"projects":"commerce");
}
export function adminDelegationOptionsForRecipient(
 options:readonly AdminAccessDelegationOption[],role:string,
):readonly AdminAccessDelegationOption[] {
 if(role==="external")return options.filter(option=>isAdminPilotageDelegationOption(option)||
   (option.scope_key!=="document"&&option.scope_key!==FINANCE_VISA_DELEGATION_SCOPE&&isAdminBusinessObjectDelegationOption(option))||
   ((option.scope_key==="projects.planning"||option.scope_key==="resources.staffing")&&isAdminProjectDelegationOption(option)));
 if(role==="finance_director")return options.filter(isAdminFinanceOverviewDelegationOption);
 return ["manager","member","user"].includes(role)?options.filter(option=>!isAdminFinanceOverviewDelegationOption(option)&&
  ((option.scope_key!==FINANCE_VISA_DELEGATION_SCOPE&&
    !(option.scope_key===FINANCE_EXPENSES_DELEGATION_SCOPE&&option.permission_key==="VALIDATE"))||role==="manager")):[];
}
export function isAdminAccessDelegationAction(action:string):action is AdminAccessDelegationAction {
 return (ADMIN_ACCESS_DELEGATION_ACTIONS as readonly string[]).includes(action);
}
function object(value:unknown){
 return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
export function adminManagerTeamValidation(value:unknown,tenant:string,recipient:string):boolean|null{
 const row=object(value);
 return row&&Object.keys(row).length===4&&row.organization_id===tenant&&row.user_id===recipient
  &&row.scope_key===MANAGER_TEAM_VALIDATION_SCOPE&&typeof row.validated==="boolean"?row.validated:null;
}
function option(value:unknown):AdminAccessDelegationOption|null {
 const row=object(value);
 if(!row||!key(row.module_key)||!key(row.permission_key)||!key(row.scope_key))return null;
 return {module_key:row.module_key,permission_key:row.permission_key,scope_key:row.scope_key};
}
export function adminAccessDelegationOptions(value:unknown,tenant:string):AdminAccessDelegationOption[]|null {
 const row=object(value);
 if(!row||row.organization_id!==tenant||!Array.isArray(row.options)||row.options.length>250)return null;
 const options:AdminAccessDelegationOption[]=[];
 for(const raw of row.options){
  const parsed=option(raw);
  if(!parsed||options.some(item=>sameDelegationOption(item,parsed)))return null;
  options.push(parsed);
 }
 return options;
}
function adminScopedDelegationOffers(value:unknown,tenant:string,recipient:string,scopeId:string,
 scope:AdminProjectDelegationScope|AdminTenantDelegationScope|AdminBusinessObjectDelegationScope):AdminProjectDelegationOffer[]|null {
 const row=object(value);
 if(!row||row.user_id!==recipient||row.scope_key!==scope||row.scope_id!==scopeId
   ||!adminAccessDelegationTimestamp(row.checked_at))return null;
 const options=adminAccessDelegationOptions(value,tenant);
 if(!options)return null;
 const offers:AdminProjectDelegationOffer[]=[];
 const rawOptions=row.options as Record<string,unknown>[];
 for(const [index,parsed] of options.entries()){
  const end=rawOptions[index].max_ends_at;
  const validate = isAdminTenantDelegationScope(scope) ? isAdminTenantDelegationOption
   : isAdminBusinessObjectDelegationScope(scope) ? isAdminBusinessObjectDelegationOption : isAdminProjectDelegationOption;
  if(parsed.scope_key!==scope||!validate(parsed)
    ||((isAdminTenantDelegationScope(scope)||isAdminBusinessObjectDelegationScope(scope)||isTimedProjectDelegationScope(scope))&&end===null)
    ||(end!==null&&(!adminAccessDelegationTimestamp(end)||Date.parse(end)<=Date.parse(row.checked_at))))return null;
  offers.push({...parsed,max_ends_at:end});
 }
 return offers;
}
export function adminProjectDelegationOffers(value:unknown,tenant:string,recipient:string,project:string,scope:AdminProjectDelegationScope="project"){
 return adminScopedDelegationOffers(value,tenant,recipient,project,scope);
}
export function adminTenantDelegationOffers(value:unknown,tenant:string,recipient:string,scope:AdminTenantDelegationScope){
 return adminScopedDelegationOffers(value,tenant,recipient,tenant,scope);
}
export function adminPilotageDelegationOffers(value:unknown,tenant:string,recipient:string){
 return adminTenantDelegationOffers(value,tenant,recipient,PILOTAGE_ACCESS_SHARING_SCOPE);
}
export function adminPublishedOrderDelegationOffers(value:unknown,tenant:string,recipient:string,order:string){
 return adminBusinessObjectDelegationOffers(value,tenant,recipient,order,PUBLISHED_ORDER_DELEGATION_SCOPE);
}
export function adminBusinessObjectDelegationOffers(value:unknown,tenant:string,recipient:string,id:string,scope:AdminBusinessObjectDelegationScope){
 return adminScopedDelegationOffers(value,tenant,recipient,id,scope);
}

export function adminAccessDelegationGrantIds(value:unknown,tenant:string,recipient:string):string[]|null {
 const row=object(value);
 if(!row||row.organization_id!==tenant||row.user_id!==recipient||!Array.isArray(row.grant_ids)||
   row.grant_ids.length>250||!row.grant_ids.every(uuid)||new Set(row.grant_ids).size!==row.grant_ids.length)return null;
 return row.grant_ids;
}
export function adminAccessDelegationRule(value:unknown,tenant:string):AdminAccessDelegationRule|null {
 const row=object(value);
 const identity=option(value);
 if(!row||!identity||row.organization_id!==tenant||!uuid(row.id)||!uuid(row.user_id)||!uuid(row.scope_id)||
   !adminAccessDelegationTimestamp(row.starts_at)||
   (row.ends_at!==null&&!adminAccessDelegationTimestamp(row.ends_at))||
   (row.revoked_at!==null&&!adminAccessDelegationTimestamp(row.revoked_at))||
   (row.ends_at!==null&&Date.parse(row.ends_at)<=Date.parse(row.starts_at)))return null;
 const suspended=object(row.suspension);
 if(row.suspension!=null&&(!suspended||!adminAccessDelegationTimestamp(suspended.suspended_at)
  ||suspended.suspended_at!==row.ends_at||row.revoked_at!==null
  ||(suspended.original_ends_at!==null&&(!adminAccessDelegationTimestamp(suspended.original_ends_at)
     ||Date.parse(suspended.original_ends_at)<Date.parse(suspended.suspended_at)))))return null;
 const suspension=suspended?{suspended_at:suspended.suspended_at as string,original_ends_at:suspended.original_ends_at as string|null}:null;
 return {...identity,id:row.id,organization_id:tenant,user_id:row.user_id,scope_id:row.scope_id,
  ...(suspension?{suspension}:{}),
  starts_at:row.starts_at,ends_at:row.ends_at,revoked_at:row.revoked_at};
}
export function adminDelegationExpiry(
 duration:""|"temporary"|"permanent", localEnd:string, maxEnd:string|null, now:number,
):string|null|undefined {
 if(maxEnd===null&&duration!=="temporary")return duration==="permanent"?null:undefined;
 const end=Date.parse(localEnd);
 if(!Number.isFinite(end)||end<=now||(maxEnd!==null&&end>Date.parse(maxEnd)))return undefined;
 return new Date(end).toISOString();
}

export function canShortenDelegation(rule:AdminAccessDelegationRule,now:number) {
 return (isAdminProjectDelegationOption(rule)||isAdminTenantDelegationOption(rule)||isAdminBusinessObjectDelegationOption(rule))&&rule.revoked_at===null&&
  !rule.suspension&&Date.parse(rule.starts_at)<=now&&(rule.ends_at===null||Date.parse(rule.ends_at)>now);
}

export function canReactivateDelegation(rule:AdminAccessDelegationRule,now:number){
 return rule.revoked_at===null&&Boolean(rule.suspension&&
  (rule.suspension.original_ends_at===null||Date.parse(rule.suspension.original_ends_at)>now));
}

export function isShorterDelegationExpiry(rule:AdminAccessDelegationRule,end:string,now:number) {
 const newEnd=Date.parse(end);
 return canShortenDelegation(rule,now)&&Number.isFinite(newEnd)&&newEnd>now&&
  (rule.ends_at===null||newEnd<Date.parse(rule.ends_at));
}

export function validAdminAccessDelegationPayload(action:AdminAccessDelegationAction,patch:Record<string,unknown>){
 if(action==="revoke_access_delegation"||action==="suspend_access_delegation"||action==="reactivate_access_delegation")
  return Object.keys(patch).length===0;
 if(action==="extend_access_delegation"||action==="shorten_access_delegation")
  return Object.keys(patch).length===1&&adminAccessDelegationTimestamp(patch.ends_at);
 const selected=option(patch);
 return selected!==null&&(!isTimedProjectDelegationScope(selected.scope_key)||adminAccessDelegationTimestamp(patch.ends_at))&&(isAdminProjectDelegationOption(selected)||
  ((isAdminTenantDelegationOption(selected)||isAdminBusinessObjectDelegationOption(selected))&&adminAccessDelegationTimestamp(patch.ends_at)))&&uuid(patch.scope_id)&&
  (patch.starts_at==null||adminAccessDelegationTimestamp(patch.starts_at))&&
  (patch.ends_at==null||adminAccessDelegationTimestamp(patch.ends_at))&&
  (typeof patch.starts_at!=="string"||typeof patch.ends_at!=="string"||Date.parse(patch.ends_at)>Date.parse(patch.starts_at));
}
