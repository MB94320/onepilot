import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {readAdminProjectRoleAssignment,readAdminProjectRoleAssignments,readAdminProjectRoleCatalog} from "../../src/lib/admin/adminProjectRoleAssignment.ts";

const tenant="10000000-0000-0000-0000-000000000001";
const user="20000000-0000-0000-0000-000000000001";
const assignment={
 id:"30000000-0000-0000-0000-000000000001",organization_id:tenant,user_id:user,
 project_id:"40000000-0000-0000-0000-000000000001",role_key:"manager",
 starts_at:"2026-12-03T08:00:00Z",ends_at:null,revoked_at:null,suspended_at:null,status:"active",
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

test("the project-role catalog limits the options to the recipient's primary role and tenant",()=>{
 const profiles={
  organization_id:tenant,
  profiles:[
   {role_key:"member",eligible_primary_roles:["external"],permissions:assignment.permissions},
   {role_key:"manager",eligible_primary_roles:["member","external"],permissions:assignment.permissions},
  ],
 };
 assert.deepEqual(readAdminProjectRoleCatalog(profiles,tenant,"external"),["member","manager"]);
 assert.deepEqual(readAdminProjectRoleCatalog(profiles,tenant,"user"),["manager"]);
 assert.deepEqual(readAdminProjectRoleCatalog(profiles,tenant,"admin"),[]);
 assert.throws(()=>readAdminProjectRoleCatalog(profiles,user,"external"));
});

test("a server-confirmed suspension is shown with its recorded timestamp",()=>{
 const suspended={...assignment,status:"suspended",suspended_at:"2026-12-03T08:03:00Z"};
 assert.deepEqual(readAdminProjectRoleAssignment(suspended,tenant,user),suspended);
 assert.throws(()=>readAdminProjectRoleAssignment({...suspended,suspended_at:"invalid"},tenant,user));
});


test("assignment provenance and declared rights survive an unavailable management catalog",()=>{
 const file=readFileSync("src/components/admin/AdminProjectRoles.tsx","utf8");
 assert.match(file,/Promise\.allSettled/);
 const assignmentConfirmed=file.indexOf("setRows(readAdminProjectRoleAssignments");
 const catalogDecision=file.indexOf('if(catalog.status==="fulfilled"');
 assert.ok(assignmentConfirmed>=0&&catalogDecision>assignmentConfirmed);
 assert.match(file,/profiles===null&&<P6CoverageNotice title=\{copy\.catalogUnavailable\}/);
 assert.match(file,/profiles!==null&&row\.status!=="revoked"/);
 assert.match(file,/row\.permissions\.map\(permission=>domainLabel\(permission\.module_key,locale\)/);
 assert.match(file,/copy\.assignmentRegister/);
 assert.match(file,/restrictions explicites déterminent l’accès effectif/);
});
