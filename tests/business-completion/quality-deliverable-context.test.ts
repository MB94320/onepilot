import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectDeliverablePlanningSource,readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';

const projectId='c2900f0c-84a2-41c4-93c2-a968d220a9cc';
const taskId='ae9ab7ec-bd32-4c98-8a56-4457d9eb9b8a';
const otherProjectId='f191e2fc-2a5a-4de9-999d-000000000001';
const scope={project:{id:projectId},tasks:[{id:taskId,name:'Revue de la procédure'}]};

test('the deliverable source opens the exact WBS task in the same tenant Project Planning view',()=>{
 const source=projectDeliverablePlanningSource('asteria-industries',{project_id:projectId,task_id:taskId},scope);
 assert.equal(source.kind,'linked');
 if(source.kind!=='linked')return;
 const url=new URL(source.href,'http://localhost:3000');
 assert.equal(url.pathname,`/asteria-industries/projects/${projectId}`);
 assert.equal(source.name,'Revue de la procédure');
 const context=readProjectDetailContext(url.searchParams);
 assert.equal(context.view,'planning');
 assert.equal(context.planningTask,taskId);
});

test('the deliverable distinguishes an unlinked WBS task from a source outside the authorized project read',()=>{
 assert.deepEqual(projectDeliverablePlanningSource('nexa',{project_id:projectId,task_id:null},scope),{kind:'not-linked'});
 for(const [record,authorized] of [
  [{project_id:projectId,task_id:taskId},{...scope,tasks:[]}],
  [{project_id:otherProjectId,task_id:taskId},scope],
  [{project_id:projectId,task_id:'wrong-id'},scope],
 ] as const)assert.deepEqual(projectDeliverablePlanningSource('nexa',record,authorized),{kind:'unavailable'});
});

test('Quality delegates deliverable creation and editing to the canonical Project forms',()=>{
 const source=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 assert.match(source,/<ProjectDeliverableCreateForm orgId=\{organizationId\}/);
 assert.match(source,/<ProjectEntityForm table="project_deliverables"/);
 assert.match(source,/canWrite&&data\.staffing\.canWrite/);
 assert.match(source,/eq\('organization_id',organizationId\)/);
 assert.match(source,/projects\/workflow\?section=deliveries/);
 assert.match(source,/projectDeliverablePlanningSource\(orgId,\{project_id:record\.project_id,task_id:record\.task_id\},data\.staffing\)/);
 assert.match(source,/planningSource\?\.kind==='linked'&&<Link[^>]+href=\{planningSource.href\}/);
 assert.doesNotMatch(source,/\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
});

test('direct editing cannot replace delivery controls, transmission or client decisions',()=>{
 const source=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(source,/deliveryControlled=new Set<string>\(DELIVERY_WORKFLOW_FIELDS\)/);
 assert.match(source,/deliveryControlled\.has\(item\.key\)/);
 assert.match(source,/if\(item\.readonly\|\|/);
});
