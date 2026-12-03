export type AdminProjectRole = "member" | "manager";
type ProjectRolePermission = {module_key:"projects"|"finance";permission_key:"READ";scope_key:"project"};

export type AdminProjectRoleAssignment = {
 id:string; organization_id:string; user_id:string; project_id:string;
 role_key:AdminProjectRole; starts_at:string; ends_at:string|null; revoked_at:string|null; suspended_at:string|null;
 status:"scheduled"|"active"|"expired"|"suspended"|"revoked";
 permissions:ProjectRolePermission[];
};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const isUuid=(value:unknown):value is string=>typeof value==="string"&&uuid.test(value);
const isTime=(value:unknown):value is string=>typeof value==="string"&&Number.isFinite(Date.parse(value));

const isRole=(value:unknown):value is AdminProjectRole=>value==="member"||value==="manager";

function isProjectReadSet(value:unknown):value is ProjectRolePermission[]{
 return Array.isArray(value)&&value.length===2&&new Set(value.map(p=>p?.module_key)).size===2&&
  value.every(p=>p&&(p.module_key==="projects"||p.module_key==="finance")&&p.permission_key==="READ"&&p.scope_key==="project");
}

export function readAdminProjectRoleCatalog(raw:unknown,tenant:string,primaryRole:string):AdminProjectRole[]{
 const data=raw as {organization_id?:string;profiles?:Array<{role_key?:unknown;eligible_primary_roles?:unknown;permissions?:unknown}>}|null;
 if(!data||data.organization_id!==tenant||!Array.isArray(data.profiles)||data.profiles.length>2)
  throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 const seen=new Set<AdminProjectRole>();
 const available:AdminProjectRole[]=[];
 for(const profile of data.profiles){
  if(!profile||!isRole(profile.role_key)||seen.has(profile.role_key)||!Array.isArray(profile.eligible_primary_roles)||
    profile.eligible_primary_roles.some(role=>role!=="member"&&role!=="external")||!isProjectReadSet(profile.permissions))
   throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
  seen.add(profile.role_key);
  if(profile.eligible_primary_roles.includes(primaryRole==="user"?"member":primaryRole))available.push(profile.role_key);
 }
 return available;
}

export function readAdminProjectRoleAssignment(raw:unknown,tenant:string,user:string):AdminProjectRoleAssignment{
 const row=raw as Partial<AdminProjectRoleAssignment>|null;
 if(!row||row.organization_id!==tenant||row.user_id!==user||!isUuid(row.id)||!isUuid(row.project_id)||
   !isRole(row.role_key)||!isTime(row.starts_at)||(row.ends_at!==null&&!isTime(row.ends_at))||
   (row.revoked_at!==null&&!isTime(row.revoked_at))||(row.suspended_at!==null&&!isTime(row.suspended_at))||
   !["scheduled","active","expired","suspended","revoked"].includes(row.status??"")||
   !isProjectReadSet(row.permissions)) {
  throw Error("ADMIN_PROJECT_ROLES_UNAVAILABLE");
 }
 return row as AdminProjectRoleAssignment;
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
