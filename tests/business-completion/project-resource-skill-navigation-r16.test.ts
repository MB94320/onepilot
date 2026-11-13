import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync('src/components/projects/ProjectResourceProjectionPage.tsx','utf8');
const defaults={resource_projection:'capacity',resource_skill:''};

test('a selected Project skill survives F5 in the skills projection',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const query=mergeWorkspaceQuery(new URLSearchParams('source=project'),defaults,{resource_projection:'skills',resource_skill:id});
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams(query),defaults),{resource_projection:'skills',resource_skill:id});
 assert.match(query,/source=project/);
});

test('closing the drawer or returning to capacity clears only the skill selection',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const opened=new URLSearchParams(`resource_projection=skills&resource_skill=${id}&source=project`);
 const closed=mergeWorkspaceQuery(opened,defaults,{resource_skill:''});
 assert.doesNotMatch(closed,/resource_skill=/);
 assert.match(closed,/resource_projection=skills/);
 const capacity=mergeWorkspaceQuery(opened,defaults,{resource_projection:'capacity',resource_skill:''});
 assert.doesNotMatch(capacity,/resource_skill=/);
 assert.match(capacity,/resource_projection=capacity/);
 assert.match(capacity,/source=project/);
});

test('the drawer resolves only a skill returned by the guarded Project source',()=>{
 assert.match(source,/useWorkspaceQuery\(\{resource_projection:'capacity',resource_skill:''\}\)/);
 assert.match(source,/data\?\.skills\?\.catalog\.find\(row=>row\.id===context\.resource_skill\)\?\?null/);
 assert.match(source,/onSkill=\{resource_skill=>setContext\(\{resource_projection:'skills',resource_skill\}\)\}/);
 assert.match(source,/resource_projection==='capacity'\?\{resource_skill:''\}:\{\}/);
 assert.match(source,/onClose=\{\(\)=>setContext\(\{resource_skill:''\}\)\}/);
 assert.doesNotMatch(source,/useState<string\|null>|service_role|supabase\.auth\.admin/);
});
