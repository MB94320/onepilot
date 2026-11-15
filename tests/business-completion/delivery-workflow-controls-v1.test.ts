import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import {deliveryWorkflowActions,deliveryWorkflowError,runDeliveryWorkflow,type DeliveryWorkflowCommand} from '../../src/lib/business/deliveryWorkflow.ts';
import {projectDeliverableQualityHref} from '../../src/lib/projects/projectDetailNavigation.ts';
import {projectDeliveryReviewHref,projectDeliveryReviewReturnHref,readProjectDeliveryControlOffset,readProjectDeliveryControlSelection,readProjectDeliveryReviewScope,resolveProjectDeliveryControl,qualityDeliveryControlHref,qualityDeliveryControlReturnHref} from '../../src/lib/projects/qualityDeliverableNavigation.ts';

const id='10000000-0000-4000-8000-000000000001',project_id='20000000-0000-4000-8000-000000000001';
const draft={id,project_id,canConfigure:true,canSend:false,canRecordClientDecision:false};

test('the same exact deliverable exposes only the server-projected actions at each stage',async()=>{
 assert.deepEqual(deliveryWorkflowActions(draft),['configure']);
 const calls:Parameters<DeliveryWorkflowCommand>[]=[];
 const command:DeliveryWorkflowCommand=async(...params)=>{calls.push(params);};
 const flight={current:false};
 await assert.rejects(runDeliveryWorkflow('send',draft,[draft],true,flight,command,{evidenceReference:'sent-1'},'Delivery'),/DELIVERY_ACTION_UNAVAILABLE/);
 const configured={...draft,canConfigure:false,canSend:true};
 assert.deepEqual(deliveryWorkflowActions(configured),['send']);
 await runDeliveryWorkflow('send',draft,[configured],true,flight,command,{evidenceReference:'sent-1'},' Delivery ');
 const transmitted={...configured,canSend:false,canRecordClientDecision:true};
 assert.deepEqual(deliveryWorkflowActions(transmitted),['client']);
 await runDeliveryWorkflow('client',draft,[transmitted],true,flight,command,{decision:'accepted',decidedOn:'2026-11-14'},'Client acceptance');
 assert.deepEqual(calls,[['SEND_DELIVERABLE',id,{evidenceReference:'sent-1'},'Delivery'],['RECORD_DELIVERABLE_DECISION',id,{decision:'accepted',decidedOn:'2026-11-14'},'Client acceptance']]);
 assert.deepEqual(deliveryWorkflowActions({...transmitted,canRecordClientDecision:false}),[]);
});

test('stale, out-of-scope, ambiguous and concurrent writes are rejected before the existing command',async()=>{
 const row={...draft,canSend:true};
 const flight={current:false};
 let release=()=>{};
 let calls=0;
 const command:DeliveryWorkflowCommand=()=>new Promise<void>(resolve=>{calls++;release=resolve;});
 for(const [rows,ready] of [
  [[row],false],
  [[{...row,project_id:id}],true],
  [[draft],true],
  [[row,draft],true],
 ] as const){
  await assert.rejects(runDeliveryWorkflow('send',row,rows,ready,flight,command,{},'record'),/DELIVERY_ACTION_UNAVAILABLE/);
 }
 const saving=runDeliveryWorkflow('send',row,[row],true,flight,command,{},'record');
 await assert.rejects(runDeliveryWorkflow('send',row,[row],true,flight,command,{},'record'),/DELIVERY_COMMAND_PENDING/);
 assert.equal(calls,1);
 release();
 await saving;
 assert.equal(flight.current,false);
 const denied:DeliveryWorkflowCommand=async()=>{throw Object.assign(Error('opaque server message'),{code:'DELIVERY_NOT_APPROVED'});};
 await assert.rejects(runDeliveryWorkflow('send',row,[row],true,flight,denied,{},'record'),/opaque server message/);
 assert.equal(flight.current,false);
 assert.equal(deliveryWorkflowError(Object.assign(Error('opaque server message'),{code:'DELIVERY_NOT_APPROVED'}),true),'The required internal checks have not been approved.');
 assert.equal(deliveryWorkflowError(Object.assign(Error('opaque server message'),{code:'GRANT_DENIED'}),false),'Vos droits ne permettent pas cette action sur ce livrable.');
});

test('the Qualité cursor survives a confirmed transition, and a read failure provides a read-only retry',()=>{
 const org='qa';
 const query=new URLSearchParams({q:'engagement'});
 const origin=new URL(projectDeliverableQualityHref(org,draft,query,'cockpit')!,'http://localhost');
 const controls=new URL(qualityDeliveryControlHref(org,draft,[draft],origin.searchParams)!,'http://localhost');
 const back=qualityDeliveryControlReturnHref(org,controls.searchParams);
 assert.ok(back);
 assert.equal(new URL(back,'http://localhost').searchParams.get('recordId'),id);
 const read=(p:string)=>readFileSync(p,'utf8');
 const page=read('src/components/p6/P6DeliveryControls.tsx');
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 assert.match(page,/extraItems=\{actionsFor\(r\)\.map/);
 assert.match(page,/actionsFor\(detail\)\.map\(kind=><P6Button key=\{kind\} onClick=\{\(\)=>openTransition\(kind,detail\)\}/);
 assert.match(page,/detail&&!transition&&!readFailed&&<P6Drawer/);
 assert.match(page,/readFailed&&<P6EmptyState[^\n]+confirmed\?[^\n]+Retry the read to see the new state/);
 assert.match(page,/action=\{<P6Button onClick=\{onRetry\}/);
 assert.match(page,/await runDeliveryWorkflow\([\s\S]*?setConfirmed\(true\);\s*closeTransition\(\);/);
 assert.match(page,/setDecision\(''\);setDecidedOn\(''\)/);
 assert.match(page,/closeTransition=\(\)=>\{if\(!inFlight\.current\)setTransition\(null\);\}/);
 assert.match(page,/if\(!ready\|\|inFlight\.current\)return;\s*setTransition\(\{kind,row\}\);/);
 assert.match(workspace,/query.error&&view!=='deliveries'\?<P6EmptyState/);
 assert.match(workspace,/j.result\?\.id!==targetId\)\)throw Error\('IDENTITY_UNCONFIRMED'\)/);
 assert.match(workspace,/const refreshed=await query.refetch\(\)/);
 assert.match(workspace,/let requestId=intents.current.get\(key\)/);
 for(const [operation,guard] of [['SEND_DELIVERABLE','SHARE'],['RECORD_DELIVERABLE_DECISION','APPROVE']]){
  const sql=read('supabase/migrations/20261013062046_p6one_conservative_gate_decisions.sql');
  assert.ok(sql.includes(`WHEN '${operation}' THEN\n PERFORM p6one_delivery.target_guard(p_tenant,'deliverable',p_target,'${guard}')`));
 }
});

test('Project workflow independently denies export without removing authorized reads',async()=>{
 const source=readFileSync('src/app/[orgId]/(protected)/projects/workflow/page.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const Workflow=()=>null,Denied=()=>null;
 const calls:unknown[]=[];
 let context:{allowedModules:string[];tenants:{id:string;slug:string}[]}|null={
  allowedModules:['projects'],tenants:[{id:'other',slug:'other'},{id:'tenant-a',slug:'qa'}],
 };
 let reply:unknown={data:true,error:null};
 const exports:Record<string,unknown>={};
 const modules:Record<string,unknown>={
  'react/jsx-runtime':{jsx:(type:unknown,props:unknown)=>({type,props})},
  'next/navigation':{redirect:(href:string)=>{throw Error(href);}},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>context},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(name:string,args:unknown)=>{
   calls.push({name,args});
   if(reply instanceof Error)throw reply;
   return reply;
  }})},
  '@/components/p6/P6BusinessWorkspace':{P6BusinessWorkspace:Workflow},
  '@/components/p6/P6ModuleDenied':{P6ModuleDenied:Denied},
 };
 new Function('require','exports',script)((key:string)=>modules[key],exports);
 const page=exports.default as (props:{params:Promise<{orgId:string}>})=>Promise<unknown>;
 const show=(orgId:string)=>page({params:Promise.resolve({orgId})});
 const mounted=await show('qa') as {type:unknown;props:{orgId:string;module:string;canExport:boolean;authorizeExport:()=>Promise<void>}};
 assert.equal(mounted.type,Workflow);
 assert.equal(mounted.props.canExport,true);
 assert.deepEqual(calls,[{name:'p6one_authorize',args:{p_organization_id:'tenant-a',p_module_key:'projects',p_permission_key:'EXPORT'}}]);
 for(const outcome of [{data:false,error:null},{data:null,error:{}},{data:true,error:{}},{data:'true',error:null},new Error('authorization backend unavailable')]){
  reply=outcome;
  const page=await show('tenant-a') as {type:unknown;props:{canExport:boolean}};
  assert.equal(page.type,Workflow);
  assert.equal(page.props.canExport,false);
 }
 reply={data:true,error:null};
 await mounted.props.authorizeExport();
 reply={data:false,error:null};
 await assert.rejects(mounted.props.authorizeExport(),/PROJECT_WORKFLOW_EXPORT_DENIED/);
 const called=calls.length;
 assert.deepEqual(await show('outside'),{type:Denied,props:{orgId:'outside'}});
 context={...context,allowedModules:['quality']};
 await assert.rejects(mounted.props.authorizeExport(),/PROJECT_WORKFLOW_EXPORT_DENIED/);
 assert.deepEqual(await show('qa'),{type:Denied,props:{orgId:'qa'}});
 context=null;
 await assert.rejects(show('qa'),/\/login/);
 assert.equal(calls.length,called);
});

test('the controls register and the workflow surfaces consume explicit copy and export authority',()=>{
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 const controls=readFileSync('src/components/p6/P6DeliveryControls.tsx','utf8');
 assert.match(workspace,/exportProps=\{canCopy:canExport===true,canExport:canExport===true\}/);
 assert.match(workspace,/P6DeliveryControls[^>]+canExport=\{exportProps.canExport\}/);
 assert.match(workspace,/P6ProcessFlow actionPolicy=\{exportProps\}/);
 assert.match(workspace,/P6DataTable contextKey="business-entities" \{\.\.\.exportProps\}/);
 assert.match(workspace,/P6DataTable contextKey="business-reviews" \{\.\.\.exportProps\}/);
 assert.match(controls,/canExport=\{ready&&canExport===true\} canCopy=\{ready&&canExport===true\}/);
 assert.match(workspace,/workflowEnglish=language==='EN'&&\(view==='documents'\|\|view==='deliveries'\|\|deliveryReviewRequested\)/);
 assert.match(workspace,/label=\{workflowEnglish\?'Workflow section':'Section du workflow'\}/);
});


test('delivery page two restores the same authorized control, review and Quality return after F5',()=>{
 const org='qa';
 const original=new URLSearchParams({view:'pilotage',projectId:project_id,recordId:id,recordProjectId:project_id,q:'Engagement'});
 const allowed={...draft,canConfigure:false,canSend:true};
 const controlHref=qualityDeliveryControlHref(org,draft,[allowed],original,50)!;
 const control=new URL(controlHref,'http://localhost:3000');
 assert.equal(readProjectDeliveryControlOffset(control.searchParams),50);
 assert.equal(resolveProjectDeliveryControl(readProjectDeliveryControlSelection(control.searchParams)!,[allowed]),allowed);
 assert.deepEqual(deliveryWorkflowActions(allowed),['send']);
 const reviews=new URL(projectDeliveryReviewHref(org,draft,[allowed],control.searchParams)!,'http://localhost:3000');
 assert.equal(readProjectDeliveryControlOffset(reviews.searchParams),50);
 assert.equal(projectDeliveryReviewReturnHref(org,new URL(reviews.href).searchParams),controlHref);
 const quality=new URL(qualityDeliveryControlReturnHref(org,control.searchParams)!,'http://localhost:3000');
 assert.deepEqual(Object.fromEntries(quality.searchParams),Object.fromEntries(original));
 for(const value of ['-50','51','1e2','2147483650','NaN','50&deliveryOffset=50']){
  const offset=new URLSearchParams(control.search);
  const broken=new URLSearchParams(offset.toString().replace('deliveryOffset=50','deliveryOffset='+value));
  assert.equal(readProjectDeliveryControlOffset(broken),null);
  assert.equal(readProjectDeliveryControlSelection(broken),null);
  assert.equal(qualityDeliveryControlReturnHref(org,broken),null);
 }
 const source=readFileSync('src/components/p6/P6DeliveryControls.tsx','utf8');
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 assert.match(workspace,/offset=view==='deliveries'\|\|deliveryReviewRequested\?readProjectDeliveryControlOffset\(searchParams\)\?\?0:registryOffset/);
 assert.match(workspace,/setDeliveryOffset=\(next:number\)=>updateWorkspace\(\{deliveryOffset:next\?String\(next\):'',deliveryId:'',deliveryProjectId:''/);
 assert.match(source,/onClick=\{\(\)=>onOffset\(offset-deliveryControlPageSize\)\}/);
 assert.match(source,/rows.length!==deliveryControlPageSize[\s\S]*?onClick=\{\(\)=>onOffset\(offset\+deliveryControlPageSize\)\}/);
 assert.match(source,/Page précédente|Previous page/);
});

test('the exact configured deliverable opens only its own reviews and preserves Quality context on return',()=>{
 const original=qualityDeliveryControlHref('qa',draft,[draft],new URLSearchParams({projectId:project_id,recordId:id,q:'Source'}))!;
 const controls=new URL(original,'http://localhost');
 const reviewUrl=projectDeliveryReviewHref('qa',draft,[draft],controls.searchParams)!;
 const reviews=new URL(reviewUrl,'http://localhost');
 assert.deepEqual(readProjectDeliveryReviewScope(reviews.searchParams),{deliveryId:id,deliveryProjectId:project_id});
 assert.equal(projectDeliveryReviewReturnHref('qa',reviews.searchParams),original);
 assert.equal(projectDeliveryReviewHref('qa',draft,[],controls.searchParams),null);
 assert.equal(projectDeliveryReviewHref('qa',draft,[draft,draft],controls.searchParams),null);
 reviews.searchParams.append('deliveryId',id);
 assert.equal(readProjectDeliveryReviewScope(reviews.searchParams),null);
 assert.equal(projectDeliveryReviewReturnHref('qa',reviews.searchParams),null);
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 assert.match(workspace,/r.target_type==='deliverable'&&r.target_id===deliveryReviewRecord.id/);
 assert.match(workspace,/t.type==='deliverable'&&t.id===deliveryReviewRecord.id/);
 assert.match(workspace,/deliveryReviewRecord\?\.required_levels\?\.includes\(kind\)/);
 assert.match(workspace,/if\(deliveryReviewRequested&&!deliveryReviewFresh\|\|!currentTarget\|\|!template\|\|!targetKinds.includes\(reviewKind\)\)return/);
 assert.match(workspace,/props.module==='projects'\?<P6ExportPolicyProvider value=\{\{allowed:props.canExport===true&&Boolean\(authorizeExport\),authorize:authorizeExport/);
 assert.match(workspace,/Open reviews for this deliverable|Back to delivery controls/);
});
