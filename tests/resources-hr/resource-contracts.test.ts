import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createdResourceId,resourceWorkspace,resourceWorkspaceDefaults,resourceWorkspaceAliases,resourceAuditPresentation} from '../../src/lib/hr/resourceContracts.ts';
import {readWorkspaceQuery,mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const id='10000000-0000-4000-8000-000000000001';
test('resource identity comes only from the exact create result',()=>{
 for(const result of [id,{employee_id:id},{id},[{employee_id:id}]])assert.equal(createdResourceId(result),id);
 for(const result of [null,undefined,[],[id,id],{},Object.create({employee_id:id}),{employee_id:'not-an-id'},''])assert.throws(()=>createdResourceId(result));
});
test('F5 retains opted-in resource context, preserves object links, and does not persist a draft',()=>{
 const current=new URLSearchParams('project=keep-me&resource_view=table');
 const next=mergeWorkspaceQuery(current,resourceWorkspaceDefaults,{workspace:'alerts',search:'QA control',status:'active'},resourceWorkspaceAliases);
 const reloaded=readWorkspaceQuery(new URLSearchParams(next),resourceWorkspaceDefaults,resourceWorkspaceAliases);
 assert.equal(reloaded.workspace,'alerts');assert.equal(reloaded.search,'QA control');assert.equal(reloaded.status,'active');
 assert.equal(new URLSearchParams(next).get('project'),'keep-me');assert.equal(new URLSearchParams(next).get('resource_view'),'table');
 assert.equal(resourceWorkspace('__proto__'),'directory');assert.equal(resourceWorkspace('graphs'),'graphs');
 assert.ok(!Object.keys(resourceWorkspaceDefaults).some(key=>/draft|modal|authority|permission/i.test(key)));
});
test('audit presentation preserves persisted identity, actor and time without inherited labels',()=>{
 const row={id,organization_id:id,employee_id:id,entity_type:'employee',entity_id:id,action:'updated',performed_by_name:'QA actor',performed_at:'2026-10-22T12:00:00Z'};
 const presented=resourceAuditPresentation(row);
 assert.equal(presented.id,id);assert.equal(presented.actor_name,'QA actor');assert.equal(presented.created_at,row.performed_at);
 assert.equal(presented.title,'Modification');assert.equal(resourceAuditPresentation({...row,action:'__proto__'}).title,'Événement RH');
});
test('create form cannot modify an employee rediscovered by homonym',()=>{
 const source=readFileSync(new URL('../../src/components/hr/HrMemberForm.tsx',import.meta.url),'utf8');
 assert.match(source,/createdResourceId\(data\)/);
 assert.doesNotMatch(source,/employeeLookup|\.eq\("first_name",\s*formData\.firstName/);
});
test('resource register reads actual audit and never inserts a local success event',()=>{
 const source=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/ressources/page.tsx',import.meta.url),'utf8');
 assert.match(source,/hr_employee_audit_history/);assert.match(source,/Historique RH indisponible/);
 assert.doesNotMatch(source,/localAuditEvents|optimisticAuditEvents|recordHrAuditEvent|onepilot:hr-audit-history:/);
 assert.match(source,/useWorkspaceQuery\(resourceWorkspaceDefaults, resourceWorkspaceAliases\)/);
});
