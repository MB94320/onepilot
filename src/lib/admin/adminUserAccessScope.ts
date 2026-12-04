export type AdminUserGrantWindow = {
 starts_at:string|null;
 ends_at:string|null;
 revoked_at:string|null;
};

export type AdminUserGrantWindowState='current'|'scheduled'|'expired'|'revoked'|'invalid';

function timestamp(value:string|null) {
 if(value===null)return null;
 const parsed=Date.parse(value);
 return Number.isFinite(parsed)?parsed:NaN;
}

/** Mirrors the canonical grant window. This labels the projection; it never replaces action-time authorization. */
export function adminUserGrantWindowState(grant:AdminUserGrantWindow,now=Date.now()):AdminUserGrantWindowState {
 if(grant.revoked_at)return 'revoked';
 const startsAt=timestamp(grant.starts_at);
 const endsAt=timestamp(grant.ends_at);
 if(startsAt===null||Number.isNaN(startsAt)||(endsAt!==null&&Number.isNaN(endsAt))||!Number.isFinite(now))return 'invalid';
 if(endsAt!==null&&endsAt<=startsAt)return 'invalid';
 if(startsAt>now)return 'scheduled';
 if(endsAt!==null&&endsAt<=now)return 'expired';
 return 'current';
}

export type AdminUserExplicitRule = AdminUserGrantWindow & {
 id:string;
 organization_id:string;
 user_id:string;
 module_key:string;
 permission_key:string;
 scope_key:string;
 scope_id:string|null;
 effect:'allow'|'deny';
};

type AdminUserRuleScope=Pick<AdminUserExplicitRule,'organization_id'|'module_key'|'scope_key'|'scope_id'>;
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function adminUserRuleScope(rule:AdminUserRuleScope){
 const submodule=rule.scope_key.startsWith(rule.module_key+'.')?rule.scope_key:null;
 if(rule.scope_key==='project'||(submodule==='projects.planning'&&rule.scope_id!==rule.organization_id))
  return {kind:'project' as const,submodule,objectId:rule.scope_id};
 if(rule.scope_key==='tenant'||(submodule&&rule.scope_id===rule.organization_id))
  return {kind:'organization' as const,submodule,objectId:null};
 return {kind:'recorded' as const,submodule,objectId:rule.scope_id};
}

/** Reuse the same tuple as the business Project READ guard. Other rule projections remain sources only. */
export function adminUserOwnProjectRead(
 rule:Pick<AdminUserExplicitRule,'organization_id'|'user_id'|'module_key'|'scope_key'|'scope_id'|'permission_key'>,
 identity:{actorId:string;userId:string;tenantId:string|null},
){
 if(!identity.actorId||identity.actorId!==identity.userId||rule.user_id!==identity.actorId||
    rule.organization_id!==identity.tenantId||!uuid.test(rule.organization_id)||
    rule.module_key!=='projects'||rule.permission_key!=='READ'||rule.scope_key!=='project'||
    !rule.scope_id||!uuid.test(rule.scope_id)||rule.scope_id===rule.organization_id)return null;
 return {p_organization_id:rule.organization_id,p_module_key:'projects',p_permission_key:'READ',
  p_scope_key:'project',p_scope_id:rule.scope_id} as const;
}

/** A link to the protected consumer, with no assertion about effective READ. */
export function adminUserPublishedOrderTarget(rule:AdminUserExplicitRule,
 identity:{actorId:string;userId:string;tenantId:string|null},now=Date.now()){
 if(rule.organization_id!==identity.tenantId||rule.user_id!==identity.userId||!uuid.test(rule.organization_id)
  ||rule.module_key!=='commerce'||rule.permission_key!=='READ'||rule.scope_key!=='contract'||rule.effect!=='allow'
  ||!rule.scope_id||!uuid.test(rule.scope_id)||rule.scope_id===rule.organization_id
  ||!rule.ends_at||adminUserGrantWindowState(rule,now)!=='current')return null;
 return {href:`/${rule.organization_id}/commandes-consultation/${rule.scope_id.toLowerCase()}`,
  ownSession:identity.actorId===identity.userId} as const;
}

const projectDecisionSources=['role','grant','exact_delegation','consumer_guard','explicit_deny','scope','plan','tenant_boundary','identity','founder_demo_tenant'] as const;
export type AdminUserDecisionSource=(typeof projectDecisionSources)[number];

export function adminUserProjectDecision(value:unknown){
 if(!value||typeof value!=='object'||!('allowed' in value)||typeof value.allowed!=='boolean')return null;
 const found='source' in value?projectDecisionSources.find(source=>source===value.source):undefined;
 return {state:value.allowed?'allowed' as const:'denied' as const,source:found??null};
}

export function adminUserRulePresentation(rules:readonly AdminUserExplicitRule[],now=Date.now()) {
 const scope = (rule:AdminUserExplicitRule) => JSON.stringify([
  rule.organization_id, rule.user_id, rule.module_key, rule.permission_key, rule.scope_key, rule.scope_id,
 ]);
 const rows = rules.map(rule=>({rule,windowState:adminUserGrantWindowState(rule,now)}));
 const currentRestrictions = new Set(rows.filter(({rule,windowState})=>rule.effect==='deny'&&windowState==='current')
  .map(({rule})=>scope(rule)));
 return rows.map(({rule,windowState})=>({
  rule,windowState,
  exactRestrictionLoaded:rule.effect==='allow'&&windowState==='current'&&currentRestrictions.has(scope(rule)),
 }));
}

export type AdminUserRolePermission = {role_key:string;module_key:string;permission_key:string};
export type AdminUserAccessSources = {
 rules:readonly AdminUserExplicitRule[]|null;
 rolePermissions:readonly AdminUserRolePermission[]|null;
 truncated:boolean;
};

export function adminUserAccessModules(
 sources:AdminUserAccessSources,
 identity:{organizationId:string;userId:string;role:string},
) {
 const groups=new Map<string,{moduleKey:string;rolePermissions:string[];rules:AdminUserExplicitRule[]}>();
 function group(moduleKey:string) {
  const existing=groups.get(moduleKey);
  if(existing)return existing;
  const entry={moduleKey,rolePermissions:[] as string[],rules:[] as AdminUserExplicitRule[]};
  groups.set(moduleKey,entry);
  return entry;
 }
 const aliases:Record<string,string>={owner:'tenant_owner',admin:'tenant_admin',user:'member'};
 const assignedRole=identity.role.trim().toLowerCase();
 const role=Object.hasOwn(aliases,assignedRole)?aliases[assignedRole]:assignedRole;
 for(const permission of sources.rolePermissions??[]){
  if(permission.role_key===role)group(permission.module_key).rolePermissions.push(permission.permission_key);
 }
 for(const rule of sources.rules??[]){
  if(rule.organization_id===identity.organizationId&&rule.user_id===identity.userId)group(rule.module_key).rules.push(rule);
 }
 return [...groups.values()].sort((first,second)=>first.moduleKey.localeCompare(second.moduleKey));
}
