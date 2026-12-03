export type AdminProjectRoleAssignment = {
 id:string; organization_id:string; user_id:string; project_id:string;
 role_key:"manager"; starts_at:string; ends_at:string|null; revoked_at:string|null;
 status:"scheduled"|"active"|"expired"|"revoked";
 permissions:{module_key:"projects"|"finance";permission_key:"READ";scope_key:"project"}[];
};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const isUuid=(value:unknown):value is string=>typeof value==="string"&&uuid.test(value);
const isTime=(value:unknown):value is string=>typeof value==="string"&&Number.isFinite(Date.parse(value));

export function readAdminProjectRoleAssignment(raw:unknown,tenant:string,user:string):AdminProjectRoleAssignment{
 const row=raw as Partial<AdminProjectRoleAssignment>|null;
 if(!row||row.organization_id!==tenant||row.user_id!==user||!isUuid(row.id)||!isUuid(row.project_id)||
   row.role_key!=="manager"||!isTime(row.starts_at)||(row.ends_at!==null&&!isTime(row.ends_at))||
   (row.revoked_at!==null&&!isTime(row.revoked_at))||
   !["scheduled","active","expired","revoked"].includes(row.status??"")||
   !Array.isArray(row.permissions)||row.permissions.length!==2||
   new Set(row.permissions.map(permission=>permission?.module_key)).size!==2||
   row.permissions.some(permission=>!permission||!["projects","finance"].includes(permission.module_key)||
     permission.permission_key!=="READ"||permission.scope_key!=="project")) {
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
