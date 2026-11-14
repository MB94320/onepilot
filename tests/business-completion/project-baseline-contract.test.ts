import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectBaselineSchedule} from '../../src/components/projects/projectBaselineSchedule.ts';
import {validateProjectRecordRequest,projectRecordLabels} from '../../src/lib/business/projectGovernance.ts';
test('baseline uses the existing DOCUMENT governance operations, not a parallel master or editable validated record',()=>{
 const request={operation:'CREATE_PROJECT_RECORD',targetId:'7414c12d-a00e-4450-821f-7f09455b868e',requestId:'12345678-1234-4123-8123-123456789012',payload:{kind:'BASELINE',content:{title:'Baseline QA'}},reason:'Référence sous conditions'};
 assert.equal(validateProjectRecordRequest(request).payload.kind,'BASELINE');
 assert.ok(projectRecordLabels.BASELINE.includes('référence projet'));
 assert.throws(()=>validateProjectRecordRequest({...request,payload:{...request.payload,snapshot:{fake:1}}}),/VALIDATION_ERROR/);
});

test('the reference schedule resolves only the task and milestone names captured in that version',()=>{
 const tasks=[
  {id:'design',code:'T01',wbs:'1.1',name:'Design at capture',startDate:'2026-11-10',dueDate:null,plannedHours:0},
  {id:'review',code:'T02',wbs:'1.2',name:'Review at capture',plannedHours:null},
 ];
 const snapshot={
  tasks,
  milestones:[{id:'launch',code:'M1',name:'Launch at capture',plannedDate:'2026-11-12',forecastDate:null,status:'planned'}],
  dependencies:[
   {id:'incoming',predecessor:'design',successor:'review',type:'FS',lagDays:-1},
   {id:'unresolved',predecessor:'not-captured',successor:'review',type:'SS',lagDays:0},
  ],
  deliverables:[
   {id:'linked',code:'D1',name:'Evidence',taskId:'review',milestoneId:'launch',plannedDate:'2026-11-12',replannedDate:null,status:'draft',acceptanceCriteria:null},
   {id:'unlinked',code:'D2',name:'Report',taskId:null,milestoneId:'unknown',plannedDate:null,replannedDate:null,status:'draft',acceptanceCriteria:null},
  ],
 };
 const copy={notLinked:'Not linked',missingReference:'Reference missing from snapshot'};
 const schedule=projectBaselineSchedule(snapshot,copy);
 assert.deepEqual(schedule.dependencies?.map(row=>[row.predecessorLabel,row.successorLabel,row.lagDays]),[
  ['1.1 · Design at capture','1.2 · Review at capture',-1],
  [copy.missingReference,'1.2 · Review at capture',0],
 ]);
 assert.deepEqual(schedule.deliverables?.map(row=>[row.taskLabel,row.milestoneLabel,row.plannedDate,row.replannedDate]),[
  ['1.2 · Review at capture','M1 · Launch at capture','2026-11-12',null],
  [copy.notLinked,copy.missingReference,null,null],
 ]);
 assert.deepEqual(schedule.tasks?.map(row=>[row.startDate,row.dueDate,row.plannedHours]),[['2026-11-10',null,0],[undefined,undefined,null]]);
 assert.equal(tasks[0].code,'T01');
 const ambiguous=projectBaselineSchedule({...snapshot,tasks:[...tasks,{...tasks[0],name:'Untrusted duplicate'}]},copy);
 assert.equal(ambiguous.dependencies?.[0].predecessorLabel,copy.missingReference);
 assert.equal(projectBaselineSchedule({},copy).dependencies,undefined);
 assert.deepEqual(projectBaselineSchedule({dependencies:[]},copy).dependencies,[]);
});

test('Project governance renders the captured schedule in read mode with independent export rights',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/projects/[id]/[section]/page.tsx','utf8');
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const governance=readFileSync('src/components/projects/ProjectGovernancePanel.tsx','utf8');
 const snapshot=readFileSync('src/components/projects/ProjectBaselineSnapshot.tsx','utf8');
 assert.match(route,/overview: "cockpit"/);
 assert.match(project,/tab === "cockpit" && <ProjectGovernancePanel/);
 assert.match(governance,/selected.kind==='BASELINE'&&<ProjectBaselineSnapshot snapshot=\{selected.snapshot\} people=\{people\} canExport=\{canExport\}/);
 assert.match(snapshot,/if\(snapshot.schemaVersion!==2\)return/);
 for(const section of ['tasks','dependencies','milestones','deliverables']){
  assert.match(snapshot,new RegExp(`rows=\\{schedule\\.${section}\\}`));
 }
 assert.match(snapshot,/canExport=\{canExport\}/);
 assert.match(snapshot,/Reference missing from snapshot/);
 assert.match(snapshot,/This section was not captured/);
 assert.doesNotMatch(snapshot,/fetch\(|supabase\.from|href=/);
});
