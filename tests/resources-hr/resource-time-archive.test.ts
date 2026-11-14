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
