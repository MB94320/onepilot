import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sanitizeProjectMutationPatch,DELIVERY_WORKFLOW_FIELDS} from '../../src/lib/projects/projectMutationContract.ts';

const task='99999999-0000-4000-8000-000000000001';
const milestone='99999999-0000-4000-8000-000000000002';

test('deliverable UPDATE accepts canonical references, not free text or missing WBS',()=>{
 assert.deepEqual(sanitizeProjectMutationPatch('project_deliverables',{task_id:task,milestone_id:milestone}),{ok:true,patch:{task_id:task,milestone_id:milestone}});
 assert.equal(sanitizeProjectMutationPatch('project_deliverables',{milestone_id:null}).ok,true);
 for(const patch of [{task_id:null},{task_id:''},{task_id:'WBS-1'},{milestone_id:'JAL-1'},{milestone_id:false}])assert.equal(sanitizeProjectMutationPatch('project_deliverables',patch).ok,false);
 assert.equal(sanitizeProjectMutationPatch('project_milestones',{task_id:task}).ok,false);
 assert.equal(sanitizeProjectMutationPatch('project_deliverables',{project_id:task}).ok,false);
});

test('generic UPDATE cannot bypass internal controls, transmission or client decision commands',()=>{
 for(const key of DELIVERY_WORKFLOW_FIELDS)assert.deepEqual(sanitizeProjectMutationPatch('project_deliverables',{[key]:'forged'}),{ok:false,code:'DELIVERY_WORKFLOW_REQUIRED'});
 assert.equal(sanitizeProjectMutationPatch('project_deliverables',{description:'Préparation réelle',evidence_url:'preuve-production-versionnée'}).ok,true);
});

test('UPDATE checks referenced rows against tenant, project and archive state before writing',()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 const block=source.slice(source.indexOf('if (table === "project_deliverables")'),source.indexOf('if (table === "project_projects" &&'));
 assert.match(block,/\["task_id", "project_tasks"\]/);
 assert.match(block,/\["milestone_id", "project_milestones"\]/);
 assert.match(block,/eq\("organization_id", access.organizationId\)/);
 assert.match(block,/eq\("project_id", projectId\)\.is\("archived_at", null\)/);
 assert.match(block,/PLANNING_REFERENCE_SCOPE_MISMATCH/);
 assert.match(source,/await requireProjectEditAccess\(orgId,projectId\)/);
});

test('the shared editor exposes governed links and explicitly distinguishes historical quality state',()=>{
 const source=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(source,/title="Liens WBS et jalon"/);
 assert.match(source,/label=\{key==='task_id'\?'Tâche WBS source':'Jalon lié'\}/);
 assert.match(source,/planningLinks\.isPending\|\|Boolean\(planningLinks\.error\)/);
 assert.match(source,/Ancien statut qualité \(historique\)/);
 assert.match(source,/distincte des contrôles internes courants/);
});
