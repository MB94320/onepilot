import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectBaselineSchedule} from '../../src/components/projects/projectBaselineSchedule.ts';
import ts from 'typescript';
import {findProjectRecordReceipt,projectRecordLabels,sendProjectRecordIntent,validateProjectRecordRequest,type ProjectRecordIntent} from '../../src/lib/business/projectGovernance.ts';
test('baseline uses the existing DOCUMENT governance operations, not a parallel master or editable validated record',()=>{
 const request={operation:'CREATE_PROJECT_RECORD',targetId:'7414c12d-a00e-4450-821f-7f09455b868e',requestId:'12345678-1234-4123-8123-123456789012',payload:{kind:'BASELINE',content:{title:'Baseline QA'}},reason:'Référence sous conditions'};
 assert.equal(validateProjectRecordRequest(request).payload.kind,'BASELINE');
 assert.ok(projectRecordLabels.BASELINE.includes('référence projet'));
 assert.throws(()=>validateProjectRecordRequest({...request,payload:{...request.payload,snapshot:{fake:1}}}),/VALIDATION_ERROR/);
});


const organizationId='6414c12d-a00e-4450-821f-7f09455b868e';
const projectId='7414c12d-a00e-4450-821f-7f09455b868e';
const actorId='8414c12d-a00e-4450-821f-7f09455b868e';
const originalId='9414c12d-a00e-4450-821f-7f09455b868e';
const documentId='a414c12d-a00e-4450-821f-7f09455b868e';
const derivedId='b414c12d-a00e-4450-821f-7f09455b868e';
const requestId='c414c12d-a00e-4450-821f-7f09455b868e';
const original={id:originalId,document_id:documentId,organization_id:organizationId,project_id:projectId,kind:'BASELINE' as const,version:1,revision:4,
 created_by:actorId,updated_by:actorId,validated_by:actorId,source_version_id:null,status:'VALIDATED'};
const derived={...original,id:derivedId,source_version_id:originalId,version:2,revision:1,validated_by:null,status:'DRAFT'};
const intent:ProjectRecordIntent={command:validateProjectRecordRequest({operation:'REVISE_PROJECT_RECORD',targetId:originalId,requestId,payload:{},reason:'  Dépendance modifiée  '}),
 organizationId,actorId,projectId,kind:'BASELINE',source:original};

test('a lost baseline revision response resumes with the same input and one derived canonical version',async()=>{
 const calls:ProjectRecordIntent['command'][]=[];
 const ledger=new Map<string,string>();
 let versions=0;
 const send=async(command:ProjectRecordIntent['command'])=>{
  calls.push(command);
  const existing=ledger.get(command.requestId);
  if(existing)return Response.json({ok:true,result:{id:existing}});
  ledger.set(command.requestId,derivedId);
  versions++;
  throw Error('transport interrupted after persistence');
 };
 assert.deepEqual(await sendProjectRecordIntent(intent,send),{state:'unconfirmed'});
 assert.deepEqual(await sendProjectRecordIntent(intent,send),{state:'received',id:derivedId});
 assert.equal(versions,1);
 assert.deepEqual(calls,[intent.command,intent.command]);
 assert.equal(calls[0].reason,'Dépendance modifiée');
 assert.deepEqual(await sendProjectRecordIntent(intent,async()=>Response.json({error:'GRANT_DENIED',message:'Denied'},{status:403})),{state:'refused',message:'Denied'});
 for(const response of [Response.json({ok:true,result:{id:originalId}}),Response.json({ok:true,result:{id:'unknown'}}),new Response(null,{status:503})])
  assert.deepEqual(await sendProjectRecordIntent(intent,async()=>response),{state:'unconfirmed'});
});

test('the receipt reopens only the exact authorized derived version or the exact saved/approved revision',()=>{
 assert.equal(findProjectRecordReceipt(intent,derivedId,projectId,[original,derived]),derived);
 assert.equal(findProjectRecordReceipt(intent,derivedId,organizationId,[derived]),null);
 assert.equal(findProjectRecordReceipt(intent,derivedId,projectId,[derived,{...derived,organization_id:actorId}]),null);
 for(const row of [
  {...derived,organization_id:projectId},{...derived,project_id:organizationId},{...derived,created_by:documentId},
  {...derived,source_version_id:null},{...derived,source_version_id:projectId},{...derived,document_id:projectId},
  {...derived,kind:'RETEX' as const},{...derived,version:1},{...derived,status:'VALIDATED'},{...derived,revision:2},
 ])assert.equal(findProjectRecordReceipt(intent,derivedId,projectId,[row]),null);
 const draft={...original,status:'DRAFT',validated_by:null};
 const save={...intent,source:draft,command:validateProjectRecordRequest({...intent.command,operation:'SAVE_PROJECT_RECORD',payload:{revision:4,content:{title:'QA'}}})};
 assert.deepEqual(findProjectRecordReceipt(save,originalId,projectId,[{...draft,revision:5}]),{...draft,revision:5});
 assert.equal(findProjectRecordReceipt(save,originalId,projectId,[{...draft,revision:6}]),null);
 const validate={...save,command:validateProjectRecordRequest({...intent.command,operation:'VALIDATE_PROJECT_RECORD',payload:{revision:4}})};
 assert.deepEqual(findProjectRecordReceipt(validate,originalId,projectId,[{...original,revision:5}]),{...original,revision:5});
 assert.equal(findProjectRecordReceipt(validate,originalId,projectId,[{...draft,revision:5}]),null);
 assert.equal(findProjectRecordReceipt(validate,originalId,projectId,[{...original,revision:5,validated_by:documentId}]),null);
 const create={...intent,source:null,command:validateProjectRecordRequest({...intent.command,operation:'CREATE_PROJECT_RECORD',targetId:projectId,payload:{kind:'BASELINE',content:{title:'QA'}}})};
 const first={...draft,revision:1};
 assert.equal(findProjectRecordReceipt(create,originalId,projectId,[first]),first);
 assert.equal(findProjectRecordReceipt(create,originalId,projectId,[{...first,created_by:documentId}]),null);
});

test('the mounted governance handler locks duplicate events and reopens the exact receipt using read-only recovery',async()=>{
 const source=readFileSync('src/components/projects/ProjectGovernancePanel.tsx','utf8');
 const start=source.indexOf('  async function executeIntent('),end=source.indexOf('  async function command(');
 assert.ok(start>=0&&end>start);
 assert.match(source,/onClick=\{\(\)=>void executeIntent\(recovery.intent,recovery.receiptId,true\)\}/);
 assert.doesNotMatch(source,/versions\[0\]/);
 assert.ok(source.indexOf('recovery&&activeOrganization')<source.indexOf('query.isPending ?'));
 const {outputText}=ts.transpileModule(source.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 let posts=0,reads=0,persisted=false;
 const ids:string[]=[];
 let recovery:{intent:ProjectRecordIntent;receiptId:string|null}|null=null;
 let currentRead:unknown={isSuccess:false,isPlaceholderData:false};
 const inFlight={current:false};
 const bind=(actorId:string)=>{
  const values={
   inFlight,activeOrganization:organizationId,actorId,canWriteOperation:()=>true,url:'http://local.invalid',
   sendProjectRecordIntent,findProjectRecordReceipt,scopeUnavailable:'Denied',
   async fetch(_url:string,params:{body:string}){
    assert.deepEqual(JSON.parse(params.body),intent.command);
    posts++;
    if(!persisted){persisted=true;throw Error('transport');}
    return Response.json({ok:true,result:{id:derivedId}});
   },
   query:{refetch:async()=>{reads++;return currentRead;}},
   setWorking:()=>{},setRecovery:(value:typeof recovery)=>{recovery=value;},setSelectedId:(id:string)=>{ids.push(id);},
   setEditor:()=>{},setPending:()=>{},setReason:()=>{},setViewing:()=>{},
  };
  return new Function(...Object.keys(values),outputText+'\nreturn executeIntent;')(...Object.values(values)) as
   (value:ProjectRecordIntent,receiptId:string|null,retry:boolean)=>Promise<void>;
 };
 const denied=bind(organizationId),execute=bind(actorId);
 await denied(intent,null,false);
 assert.equal(posts,0);
 await Promise.all([execute(intent,null,false),execute(intent,null,false)]);
 assert.equal(posts,1);
 assert.deepEqual(recovery,{intent,receiptId:null});
 await execute(intent,null,true);
 assert.equal(posts,2);
 assert.equal(reads,1);
 assert.deepEqual(recovery,{intent,receiptId:derivedId});
 assert.deepEqual(ids,[]);
 currentRead={isSuccess:true,isPlaceholderData:false,data:{versions:[original,derived],currentSnapshot:{project:{id:projectId}}}};
 await execute(intent,derivedId,true);
 assert.equal(posts,2);
 assert.equal(reads,2);
 assert.deepEqual(ids,[derivedId]);
 assert.equal(recovery,null);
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
