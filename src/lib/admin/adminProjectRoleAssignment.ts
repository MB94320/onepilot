export type AdminProjectRole = "member" | "manager" | "project_director" | "project_manager";
export type ProjectGovernanceAction = "WRITE" | "APPROVE";
type ProjectRolePermission = {module_key:"projects"|"finance";permission_key:"READ";scope_key:"project"};

export type AdminProjectRoleAssignment = {
 id:string; organization_id:string; user_id:string; project_id:string;
 role_key:AdminProjectRole; starts_at:string; ends_at:string|null; revoked_at:string|null; suspended_at:string|null;
 status:"scheduled"|"active"|"expired"|"suspended"|"revoked";
 permissions:ProjectRolePermission[];
 governance_delegation?:{id:string;permission_key:ProjectGovernanceAction;ends_at:string;can_extend_linked?:boolean}|null;
};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const isUuid=(value:unknown):value is string=>typeof value==="string"&&uuid.test(value);
const isTime=(value:unknown):value is string=>typeof value==="string"&&Number.isFinite(Date.parse(value));

export const isProjectResponsibility=(value:unknown)=>value==="project_director"||value==="project_manager";
const isRole=(value:unknown):value is AdminProjectRole=>value==="member"||value==="manager"||isProjectResponsibility(value);

function isProjectReadSet(value:unknown):value is ProjectRolePermission[]{
 return Array.isArray(value)&&value.length===2&&new Set(value.map(p=>p?.module_key)).size===2&&
  value.every(p=>p&&(p.module_key==="projects"||p.module_key==="finance")&&p.permission_key==="READ"&&p.scope_key==="project");
}

function isProfilePermissionSet(role:AdminProjectRole,value:unknown):value is ProjectRolePermission[]{
 return isProjectResponsibility(role)?Array.isArray(value)&&value.length===0:isProjectReadSet(value);
}

export function readAdminProjectRoleCatalog(raw:unknown,tenant:string,primaryRole:string):AdminProjectRole[]{
 const data=raw as {organization_id?:string;profiles?:Array<{role_key?:unknown;eligible_primary_roles?:unknown;permissions?:unknown}>}|null;
 if(!data||data.organization_id!==tenant||!Array.isArray(data.profiles)||data.profiles.length>4)
  throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 const seen=new Set<AdminProjectRole>();
 const available:AdminProjectRole[]=[];
 for(const profile of data.profiles){
  if(!profile||!isRole(profile.role_key)||seen.has(profile.role_key)||!Array.isArray(profile.eligible_primary_roles)||
    profile.eligible_primary_roles.some(role=>isProjectResponsibility(profile.role_key)
      ?role!=="member"&&role!=="manager":role!=="member"&&role!=="external")||
    !isProfilePermissionSet(profile.role_key,profile.permissions))
   throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
  seen.add(profile.role_key);
  if(profile.eligible_primary_roles.includes(primaryRole==="user"?"member":primaryRole))available.push(profile.role_key);
 }
 return available;
}

function governanceActionForRole(role:AdminProjectRole):ProjectGovernanceAction|null{
 if(role==="project_manager")return "WRITE";
 if(role==="project_director")return "APPROVE";
 return null;
}

export function projectRoleGovernanceOffered(raw:unknown,tenant:string,primaryRole:string,role:AdminProjectRole="project_manager"){
 const action=governanceActionForRole(role);
 if(!action||!readAdminProjectRoleCatalog(raw,tenant,primaryRole).includes(role))return false;
 const catalog=raw as {profiles:{role_key:AdminProjectRole;governance_option?:unknown}[]};
 const option=catalog.profiles.find(profile=>profile.role_key===role)?.governance_option as
  {role_key?:unknown;module_key?:unknown;scope_key?:unknown;permission_key?:unknown}|null|undefined;
 return option?.role_key===role&&option.module_key==="projects"&&
  option.scope_key==="projects.governance"&&option.permission_key===action;
}

export function readAdminProjectRoleAssignment(raw:unknown,tenant:string,user:string):AdminProjectRoleAssignment{
 const row=raw as Partial<AdminProjectRoleAssignment>|null;
 if(!row||row.organization_id!==tenant||row.user_id!==user||!isUuid(row.id)||!isUuid(row.project_id)||
   !isRole(row.role_key)||!isTime(row.starts_at)||(row.ends_at!==null&&!isTime(row.ends_at))||
   (row.revoked_at!==null&&!isTime(row.revoked_at))||(row.suspended_at!==null&&!isTime(row.suspended_at))||
   !["scheduled","active","expired","suspended","revoked"].includes(row.status??"")||
   !isProfilePermissionSet(row.role_key,row.permissions)) {
  throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 }
 if(row.governance_delegation!=null&&(
  !isUuid(row.governance_delegation.id)||row.governance_delegation.permission_key!==governanceActionForRole(row.role_key)
  ||!isTime(row.governance_delegation.ends_at)
  ||(row.governance_delegation.can_extend_linked!==undefined&&typeof row.governance_delegation.can_extend_linked!=="boolean")))throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 return row as AdminProjectRoleAssignment;
}

export type AdminProjectRoleMutation =
 | {action:"create";project:string;role:AdminProjectRole;start:string|null;end:string|null;governance?:boolean}
 | {action:"extend";previous:AdminProjectRoleAssignment;end:string;extendLinked?:boolean}
 | {action:"suspend"|"reactivate"|"revoke";previous:AdminProjectRoleAssignment};

function sameInstant(first:string|null,second:string|null){
 return first===null||second===null?first===second:Date.parse(first)===Date.parse(second);
}

export function projectRoleMutationMatches(row:AdminProjectRoleAssignment,mutation:AdminProjectRoleMutation){
 if(mutation.action==="create"){
  return row.project_id===mutation.project&&row.role_key===mutation.role&&row.revoked_at===null&&row.suspended_at===null&&
   (mutation.start===null||sameInstant(row.starts_at,mutation.start))&&sameInstant(row.ends_at,mutation.end)&&
   (mutation.governance?Boolean(row.governance_delegation&&row.governance_delegation.permission_key===governanceActionForRole(mutation.role)&&sameInstant(row.governance_delegation.ends_at,mutation.end))
    :!row.governance_delegation);
 }
 const before=mutation.previous;
 if(mutation.action==="extend"){
  const linkedExpiry=mutation.extendLinked?mutation.end:before.governance_delegation?.ends_at??null;
  if(!sameInstant(row.governance_delegation?.ends_at??null,linkedExpiry))return false;
 }
 if(row.id!==before.id||row.role_key!==before.role_key||row.project_id!==before.project_id||
  !sameInstant(row.starts_at,before.starts_at)||!sameInstant(row.ends_at,mutation.action==="extend"?mutation.end:before.ends_at)
  ||row.governance_delegation?.id!==before.governance_delegation?.id
  ||row.governance_delegation?.permission_key!==before.governance_delegation?.permission_key)return false;
 if(mutation.action==="suspend")return row.suspended_at!==null&&row.revoked_at===null;
 if(mutation.action==="reactivate")return row.suspended_at===null&&row.revoked_at===null;
 if(mutation.action==="revoke")return row.revoked_at!==null&&sameInstant(row.suspended_at,before.suspended_at);
 return row.revoked_at===null&&sameInstant(row.suspended_at,before.suspended_at);
}

export function sameProjectRoleAssignment(a:AdminProjectRoleAssignment,b:AdminProjectRoleAssignment){
 return a.id===b.id&&a.organization_id===b.organization_id&&a.user_id===b.user_id&&a.project_id===b.project_id&&
  a.role_key===b.role_key&&sameInstant(a.starts_at,b.starts_at)&&sameInstant(a.ends_at,b.ends_at)&&
  sameInstant(a.revoked_at,b.revoked_at)&&sameInstant(a.suspended_at,b.suspended_at)&&
  a.governance_delegation?.id===b.governance_delegation?.id&&
  a.governance_delegation?.permission_key===b.governance_delegation?.permission_key&&
  sameInstant(a.governance_delegation?.ends_at??null,b.governance_delegation?.ends_at??null);
}

export function readAdminProjectRoleAssignments(raw:unknown,tenant:string,user:string):AdminProjectRoleAssignment[]{
 const data=raw as {organization_id?:string;user_id?:string;rows?:unknown[]}|null;
 if(!data||data.organization_id!==tenant||data.user_id!==user||!Array.isArray(data.rows)||data.rows.length>100) {
  throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 }
 const rows=data.rows.map(row=>readAdminProjectRoleAssignment(row,tenant,user));
 if(new Set(rows.map(row=>row.id)).size!==rows.length)throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 return rows;
}
