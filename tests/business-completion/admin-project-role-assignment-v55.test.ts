import assert from "node:assert/strict";
import test from "node:test";
import {readAdminProjectRoleAssignment,readAdminProjectRoleAssignments} from "../../src/lib/admin/adminProjectRoleAssignment.ts";

const tenant="10000000-0000-0000-0000-000000000001";
const user="20000000-0000-0000-0000-000000000001";
const assignment={
 id:"30000000-0000-0000-0000-000000000001",organization_id:tenant,user_id:user,
 project_id:"40000000-0000-0000-0000-000000000001",role_key:"manager",
 starts_at:"2026-12-03T08:00:00Z",ends_at:null,revoked_at:null,status:"active",
 permissions:[
  {module_key:"projects",permission_key:"READ",scope_key:"project"},
  {module_key:"finance",permission_key:"READ",scope_key:"project"},
 ],
};

test("the project-role UI accepts only the confirmed tenant, recipient and two read-only tuples",()=>{
 assert.deepEqual(readAdminProjectRoleAssignment(assignment,tenant,user),assignment);
 assert.throws(()=>readAdminProjectRoleAssignment(assignment,user,tenant));
 assert.throws(()=>readAdminProjectRoleAssignment({...assignment,role_key:"tenant_admin"},tenant,user));
 assert.throws(()=>readAdminProjectRoleAssignment({...assignment,permissions:[
  assignment.permissions[0],{...assignment.permissions[1],permission_key:"APPROVE"},
 ]},tenant,user));
});

test("unknown rows, duplicates and a missing server projection never become an empty assignment list",()=>{
 const bundle={organization_id:tenant,user_id:user,rows:[assignment]};
 assert.deepEqual(readAdminProjectRoleAssignments(bundle,tenant,user),[assignment]);
 assert.throws(()=>readAdminProjectRoleAssignments({...bundle,rows:[assignment,assignment]},tenant,user));
 assert.throws(()=>readAdminProjectRoleAssignments(null,tenant,user));
 assert.throws(()=>readAdminProjectRoleAssignments({...bundle,user_id:tenant},tenant,user));
});
