import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import * as time from '../../src/lib/hr/resourceTime.ts';

const tenant='10000000-0000-4000-8000-000000000001';
const stamp='2026-11-14T12:34:56.500Z';
const first={id:'20000000-0000-4000-8000-000000000001',employee_id:'employee-a',organization_id:tenant,
 activity_date:'2026-11-12',status:'draft',validation_manager_status:'draft',updated_at:'2026-11-12T09:00:00.123456+00:00'};
const second={...first,id:'20000000-0000-4000-8000-000000000002',status:'submitted',validation_manager_status:'submitted'};

test('time archiving only offers a complete canonical, versioned and mutable batch',()=>{
 assert.equal(time.resourceTimeCanArchive(tenant,[first,second]),true);
 for(const row of [{...first,status:'approved',validation_manager_status:'approved'},
  {...first,status:'draft',validation_manager_status:null},{...first,finalized_at:stamp},{...first,manager_validated_at:stamp},
  {...first,status:'archived'},{...first,archived_at:stamp},{...first,updated_at:null},{...first,updated_at:'invalid'},
  {...first,organization_id:'other-tenant'},{...first,id:'invalid'},{...first,employee_id:null},{...first,is_availability_row:true}]){
  assert.equal(time.resourceTimeCanArchive(tenant,[row]),false);
  assert.equal(time.resourceTimeCanArchive(tenant,[second,row]),false);
 }
 assert.equal(time.resourceTimeCanArchive(tenant,[]),false);
 assert.equal(time.resourceTimeCanArchive(tenant,[first,first]),false);
 const tooMany=Array.from({length:63},(_,index)=>({...first,id:'20000000-0000-4000-8000-'+String(index).padStart(12,'0')}));
 assert.equal(time.resourceTimeCanArchive(tenant,tooMany),false);
});

test('the real archive service submits one tenant-scoped CAS batch and handles ambiguous acknowledgement',async()=>{
 const path='src/lib/hr/saveTimeEntries.ts';
 const compiled=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const calls:{name:string;args:unknown}[]=[];
 type RpcResponse={data:string[]|null;error:{message:string;code?:string}|null;status:number};
 let reply:RpcResponse|Error={data:[second.id,first.id],error:null,status:200};
 const mockClient={async rpc(name:string,args:unknown){calls.push({name,args});if(reply instanceof Error)throw reply;return reply;}};
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>name==='./resourceTime'?time:{createClient:()=>mockClient},exports);
 const archive=exports.archiveTimeEntries as typeof import('../../src/lib/hr/saveTimeEntries.ts').archiveTimeEntries;
 assert.equal(await archive(tenant,[{...first,organization_id:'other-tenant'}],stamp),'refused');
 assert.equal(await archive(tenant,[first,first],stamp),'refused');
 assert.equal(await archive(tenant,[first],'invalid'),'refused');
 assert.equal(calls.length,0);
 assert.equal(await archive(tenant,[first,second],stamp),'acknowledged');
 assert.deepEqual(calls[0],{name:'p6one_hr_save_time_entries',args:{p_organization_id:tenant,p_entries:[first,second].map(row=>({
  id:row.id,expected_updated_at:row.updated_at,values:{status:'archived',archived_at:stamp},
 }))}});
 reply={data:null,error:{message:'RH_TIME_CONCURRENT_UPDATE'},status:400};
 assert.equal(await archive(tenant,[first,second],stamp),'conflict');
 reply={data:null,error:{message:'RH_TIME_WRITE_DENIED',code:'42501'},status:403};
 assert.equal(await archive(tenant,[first,second],stamp),'refused');
 reply={data:[first.id],error:null,status:200};
 assert.equal(await archive(tenant,[first,second],stamp),'unconfirmed');
 reply=new Error('network');
 assert.equal(await archive(tenant,[first,second],stamp),'unconfirmed');
});

test('a receipt requires all exact archived records after reread and retains validation status for restore',()=>{
 const confirmed=[first,second].map(row=>({...row,status:'archived',archived_at:'2026-11-14T12:34:56.5+00:00',updated_at:'2026-11-14T12:34:56.501Z'}));
 assert.equal(time.resourceTimeArchiveConfirmed(tenant,[first,second],stamp,confirmed),true);
 assert.equal(time.resourceTimeRestorableStatus(confirmed[0]),'draft');
 assert.equal(time.resourceTimeRestorableStatus(confirmed[1]),'submitted');
 assert.equal(time.resourceTimeArchiveConfirmed(tenant,[first,second],stamp,confirmed.slice(0,1)),false);
 for(const row of [{...confirmed[0],organization_id:'other-tenant'},{...confirmed[0],archived_at:'2026-11-14T12:33:00Z'},
  {...confirmed[0],status:'draft'},{...confirmed[0],updated_at:first.updated_at},{...confirmed[0],validation_manager_status:'submitted'},
  {...confirmed[0],employee_id:'another-person'},{...confirmed[0],activity_date:'2026-11-13'}]){
  assert.equal(time.resourceTimeArchiveConfirmed(tenant,[first,second],stamp,[row,confirmed[1]]),false);
 }
 assert.equal(time.resourceTimeArchiveConfirmed(tenant,[first,second],stamp,[...confirmed,confirmed[0]]),false);
});

test('the active Time register confirms the exact scoped batch and only rereads on uncertain success',()=>{
 const page=readFileSync('src/app/[orgId]/(protected)/rh/temps-activites/page.tsx','utf8');
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(page,/HrTimeActivitiesPage/);
 assert.equal([...source.matchAll(/onArchive=\{onArchive&&resourceTimeCanArchive/g)].length,2);
 assert.match(source,/canArchiveTime=canVerifySubmission&&viewCapabilities.canWrite&&!query.isFetching&&!query.isPlaceholderData/);
 assert.match(source,/resourceTimeSameDecisionRows\(visibleArchive.summary.detailRows,liveArchive.detailRows\)/);
 assert.match(source,/archiveTimeEntries\(data.organization.id,attempt.summary.detailRows,stamp\)/);
 assert.match(source,/await query.refetch\(\);[\s\S]*resourceTimeArchiveConfirmed\(/);
 assert.match(source,/if\(visibleArchive\?\.state==='unconfirmed'\)setArchiveDismissed\(true\)/);
 assert.match(source,/visibleArchive.state==='unconfirmed'&&<P6Button disabled=\{query.isFetching\} onClick=\{\(\)=>void verifyArchiveOnly\(\)\}/);
 assert.doesNotMatch(source,/\.update\(\{status:'archived'/);
});

test('the table renders archive availability from state and the event lock blocks overlapping operations before React renders',async()=>{
 const source=readFileSync('src/components/hr/HrTimeActivitiesPage.tsx','utf8');
 assert.match(source,/const canStartArchive=canArchiveTime&&!visibleArchive&&archive\?\.state!=='pending'/);
 assert.match(source,/onArchive=\{canStartArchive\?openArchive:undefined\}/);
 const actions=source.slice(source.indexOf('  function openArchive('),source.indexOf('  const projectDetailRequested='));
 assert.ok(actions.includes('verifyArchiveOnly'));
 const {outputText}=ts.transpileModule(actions,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const summary={organization_id:tenant,detailRows:[first,second]};
 type Draft={summary:typeof summary;scope:string;state:string;stamp?:string};
 const archivePending={current:false};
 let draft:Draft|null=null;
 let receipt:{organizationId:string;count:number}|null=null;
 let dismissed=false;
 let commands=0,reads=0,mayRead=false;
 let resolveCommand:(value:'unconfirmed')=>void=()=>assert.fail('No archive started');
 let resolveRead:()=>void=()=>assert.fail('No read started');
 const dependencies={
  data:{organization:{id:tenant}},
  archivePending,
  archiveScope:'period=all',
  canConfirmArchive:true,
  archiveTimeEntries:async (organizationId:string,rows:typeof summary.detailRows,attemptStamp:string)=>{
   assert.equal(organizationId,tenant);
   assert.deepEqual(rows,summary.detailRows);
   assert.ok(Number.isFinite(Date.parse(attemptStamp)));
   commands++;
   return new Promise<'unconfirmed'>(resolve=>{resolveCommand=resolve;});
  },
  query:{isFetching:false,async refetch(){
   reads++;
   if(!mayRead)return {isSuccess:false};
   const operationStamp=draft?.stamp;
   await new Promise<void>(resolve=>{resolveRead=resolve;});
   return {isSuccess:true,data:{organization:{id:tenant},entries:summary.detailRows.map(row=>({...row,status:'archived',archived_at:operationStamp,updated_at:stamp}))}};
  }},
  resourceTimeArchiveConfirmed:time.resourceTimeArchiveConfirmed,
  setArchive:(value:Draft|null|((previous:Draft|null)=>Draft|null))=>{draft=typeof value==='function'?value(draft):value;},
  setArchiveReceipt:(value:typeof receipt)=>{receipt=value;},
  setArchiveDismissed:(value:boolean)=>{dismissed=value;},
 };
 const mount=(visibleArchive:Draft|null,canStartArchive:boolean)=>{
  const bindings={...dependencies,visibleArchive,canStartArchive};
  return new Function(...Object.keys(bindings),outputText+'\nreturn {openArchive,submitArchive,closeArchive,verifyArchiveOnly};')(...Object.values(bindings)) as {
   openArchive:(value:typeof summary)=>void;submitArchive:()=>Promise<void>;closeArchive:()=>void;verifyArchiveOnly:()=>Promise<void>;
  };
 };
 mount(null,false).openArchive(summary);
 assert.equal(draft,null);
 mount(null,true).openArchive(summary);
 const review={summary,scope:'period=all',state:'review'};
 assert.deepEqual(draft,review);
 const handlers=mount(review,false);
 const request=handlers.submitArchive();
 const inFlight=draft;
 await handlers.submitArchive();
 handlers.closeArchive();
 mount(null,true).openArchive({...summary,detailRows:[first]});
 assert.equal(archivePending.current,true);
 assert.deepEqual(draft,inFlight);
 assert.equal(commands,1);
 resolveCommand('unconfirmed');
 await request;
 assert.equal(archivePending.current,false);
 assert.equal(reads,1);
 const recoverable=draft as Draft|null;
 assert.equal(recoverable?.state,'unconfirmed');
 assert.equal(receipt,null);
 const recovery=mount(recoverable,false);
 recovery.closeArchive();
 assert.equal(dismissed,true);
 assert.equal(draft,recoverable);
 mayRead=true;
 const verification=recovery.verifyArchiveOnly();
 await recovery.verifyArchiveOnly();
 assert.equal(reads,2);
 assert.equal(commands,1);
 resolveRead();
 await verification;
 assert.equal(draft,null);
 assert.deepEqual(receipt,{organizationId:tenant,count:2});
 assert.equal(archivePending.current,false);
});
