import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {projectRoleGovernanceOffered,projectRoleMutationMatches,readAdminProjectRoleAssignment,readAdminProjectRoleAssignments,readAdminProjectRoleCatalog,sameProjectRoleAssignment} from "../../src/lib/admin/adminProjectRoleAssignment.ts";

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

test("project directors and managers are assignable responsibilities without bundled rights",()=>{
 const profiles={organization_id:tenant,profiles:[
  {role_key:"project_director",eligible_primary_roles:["member","manager"],permissions:[]},
  {role_key:"project_manager",eligible_primary_roles:["member","manager"],permissions:[]},
 ]};
 assert.deepEqual(readAdminProjectRoleCatalog(profiles,tenant,"manager"),["project_director","project_manager"]);
 assert.deepEqual(readAdminProjectRoleCatalog(profiles,tenant,"user"),["project_director","project_manager"]);
 assert.deepEqual(readAdminProjectRoleCatalog(profiles,tenant,"external"),[]);
 for(const profile of profiles.profiles){
  const row={...assignment,role_key:profile.role_key,permissions:[]};
  assert.deepEqual(readAdminProjectRoleAssignment(row,tenant,user),row);
  assert.throws(()=>readAdminProjectRoleAssignment({...row,permissions:assignment.permissions},tenant,user));
 }
});

test("the project manager's explicit governance option keeps the scoped grant separate from historical responsibilities",()=>{
 const exact={role_key:"project_manager",module_key:"projects",permission_key:"WRITE",scope_key:"projects.governance"};
 const profiles=[{role_key:"project_manager",eligible_primary_roles:["member","manager"],permissions:[],governance_option:exact}];
 const catalog={organization_id:tenant,profiles};
 assert.equal(projectRoleGovernanceOffered(catalog,tenant,"manager"),true);
 assert.equal(projectRoleGovernanceOffered(catalog,tenant,"external"),false);
 assert.equal(projectRoleGovernanceOffered({...catalog,profiles:[{...profiles[0],governance_option:{...exact,scope_key:"project"}}]},tenant,"manager"),false);
 const metadata={...assignment,role_key:"project_manager",permissions:[],ends_at:"2026-12-03T08:30:00Z"};
 const linked={...metadata,governance_delegation:{id:tenant,permission_key:"WRITE",ends_at:metadata.ends_at}};
 const receipt=readAdminProjectRoleAssignment(linked,tenant,user);
 const request={action:"create",role:"project_manager",project:metadata.project_id,start:null,end:metadata.ends_at,governance:true} as const;
 assert.ok(projectRoleMutationMatches(receipt,request));
 assert.ok(!projectRoleMutationMatches(readAdminProjectRoleAssignment(metadata,tenant,user),request));
 assert.ok(!projectRoleMutationMatches(receipt,{...request,governance:false}));
 assert.throws(()=>readAdminProjectRoleAssignment({...linked,governance_delegation:{...linked.governance_delegation,permission_key:"APPROVE"}},tenant,user));
 assert.ok(!sameProjectRoleAssignment(receipt,{...receipt,governance_delegation:null}));
 assert.match(readFileSync("src/components/admin/AdminProjectRoles.tsx","utf8"),/linkedAction\?\{p_governance:true\}:\{\}/);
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


test("creation confirms the requested project, profile, and exact dated or permanent window",()=>{
 const prior=readAdminProjectRoleAssignment(assignment,tenant,user);
 const end="2026-12-03T08:30:00Z";
 const create={action:"create",project:prior.project_id,role:prior.role_key,start:prior.starts_at,end} as const;
 assert.ok(projectRoleMutationMatches({...prior,ends_at:"2026-12-03T09:30:00+01:00"},create));
 assert.ok(!projectRoleMutationMatches(prior,create));
 assert.ok(!projectRoleMutationMatches({...prior,ends_at:end,role_key:"member"},create));
 assert.ok(!projectRoleMutationMatches({...prior,ends_at:end,suspended_at:prior.starts_at},create));
 assert.ok(!projectRoleMutationMatches({...prior,ends_at:end,starts_at:end},create));
 assert.ok(projectRoleMutationMatches(prior,{...create,start:null,end:null}));
});

test("lifecycle changes and readback validate the same persisted project and account",()=>{
 const prior={...readAdminProjectRoleAssignment(assignment,tenant,user),ends_at:"2026-12-03T08:30:00Z"};
 const revoked={...prior,revoked_at:"2026-12-03T08:10:00Z",status:"revoked"} as const;
 assert.ok(projectRoleMutationMatches(revoked,{action:"revoke",previous:prior}));
 assert.ok(!projectRoleMutationMatches({...revoked,ends_at:null},{action:"revoke",previous:prior}));
 const suspended={...prior,suspended_at:revoked.revoked_at};
 assert.ok(projectRoleMutationMatches(suspended,{action:"suspend",previous:prior}));
 assert.ok(projectRoleMutationMatches(prior,{action:"reactivate",previous:suspended}));
 assert.ok(!projectRoleMutationMatches(prior,{action:"suspend",previous:prior}));
 const prolonged={...suspended,ends_at:"2026-12-03T09:00:00Z"};
 assert.ok(projectRoleMutationMatches(prolonged,{action:"extend",previous:suspended,end:prolonged.ends_at}));
 assert.ok(sameProjectRoleAssignment({...revoked,revoked_at:"2026-12-03T09:10:00+01:00"},revoked));
 assert.ok(!sameProjectRoleAssignment({...revoked,project_id:tenant},revoked));
 assert.ok(!sameProjectRoleAssignment({...revoked,user_id:tenant},revoked));
 assert.ok(!sameProjectRoleAssignment(prior,revoked));
});

test("a project role requires a deliberate permanent or dated duration before submission",()=>{
  const file=readFileSync("src/components/admin/AdminProjectRoles.tsx","utf8");
  assert.match(file,/adminDelegationExpiry\(duration,ends,governance\?governanceOffer\?\.max_ends_at\?\?null:null,openedAt\)/);
  assert.match(file,/end!==undefined/);
  assert.match(file,/duration==="temporary"&&<label[\s\S]*?required className/);
  assert.match(file,/if\(!role\|\|end===undefined\)return/);
});

test("linked renewal must confirm both persisted expiries while role-only renewal preserves the grant expiry",()=>{
 const linkedEnd="2026-12-03T08:30:00Z";
 const requestedEnd="2026-12-03T08:40:00Z";
 const before=readAdminProjectRoleAssignment({...assignment,role_key:"project_manager",permissions:[],ends_at:linkedEnd,
  governance_delegation:{id:tenant,permission_key:"WRITE",ends_at:linkedEnd,can_extend_linked:true}},tenant,user);
 assert.equal(before.governance_delegation?.can_extend_linked,true);
 assert.throws(()=>readAdminProjectRoleAssignment({...before,
  governance_delegation:{...before.governance_delegation,can_extend_linked:"true"}},tenant,user));
 assert.ok(before.governance_delegation);
 const roleOnly={...before,ends_at:requestedEnd};
 const extended={...roleOnly,governance_delegation:{...before.governance_delegation,ends_at:requestedEnd}};
 const explicit={action:"extend",previous:before,end:requestedEnd,extendLinked:true} as const;
 assert.equal(projectRoleMutationMatches(roleOnly,explicit),false);
 assert.equal(projectRoleMutationMatches(extended,explicit),true);
 assert.equal(projectRoleMutationMatches(roleOnly,{...explicit,extendLinked:false}),true);
 assert.equal(projectRoleMutationMatches(extended,{...explicit,extendLinked:false}),false);
 assert.equal(projectRoleMutationMatches({...extended,governance_delegation:{...extended.governance_delegation,id:user}},explicit),false);
 assert.equal(sameProjectRoleAssignment(extended,roleOnly),false);
 const source=readFileSync("src/components/admin/AdminProjectRoles.tsx","utf8");
 assert.match(source,/can_extend_linked===true/);
 assert.match(source,/useState\(false\);[\s\S]*setExtendLinked\(false\)/);
 assert.match(source,/extending&&extendLinked/);
});

test("a Director can opt into exact APPROVE without inheriting the Manager WRITE action",()=>{
 const option={role_key:"project_director",module_key:"projects",permission_key:"APPROVE",scope_key:"projects.governance"};
 const profile={role_key:"project_director",eligible_primary_roles:["member","manager"],permissions:[],governance_option:option};
 const catalog={organization_id:tenant,profiles:[profile]};
 assert.ok(projectRoleGovernanceOffered(catalog,tenant,"manager","project_director"));
 assert.equal(projectRoleGovernanceOffered(catalog,tenant,"external","project_director"),false);
 assert.equal(projectRoleGovernanceOffered(catalog,tenant,"manager","project_manager"),false);
 const end="2026-12-03T08:20:00Z";
 const raw={...assignment,role_key:"project_director",permissions:[],ends_at:end,governance_delegation:{
  id:tenant,permission_key:"APPROVE",ends_at:end,can_extend_linked:true}};
 const receipt=readAdminProjectRoleAssignment(raw,tenant,user);
 assert.ok(projectRoleMutationMatches(receipt,{action:"create",project:receipt.project_id,
  role:"project_director",start:null,end,governance:true}));
 assert.throws(()=>readAdminProjectRoleAssignment({...raw,governance_delegation:{...raw.governance_delegation,permission_key:"WRITE"}},tenant,user));
});

test("the project-role register can recover from a read failure or ambiguous receipt without replaying the command",()=>{
 const panel=readFileSync("src/components/admin/AdminProjectRoles.tsx","utf8");
 const recovery=panel.match(/function reloadAssignments\(\)\{([\s\S]*?)\n \}/)?.[1];
 assert.ok(recovery);
 assert.match(recovery,/setRows\(null\)/);
 assert.match(recovery,/setReadRevision\(revision=>revision\+1\)/);
 assert.doesNotMatch(recovery,/\brpc\b|\bsubmit\b|\bfetch\b/);
 assert.match(panel,/\[tenantId,userId,primaryRole,readRevision\]/);
 assert.equal(panel.match(/onClick=\{reloadAssignments\}/g)?.length,2);
});
