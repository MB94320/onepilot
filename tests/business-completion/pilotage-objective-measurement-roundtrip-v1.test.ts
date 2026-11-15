import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {pilotageRegisterWorkspaceDefaults} from '../../src/lib/pilotage/registerContext.ts';
import {requestObjectiveMeasurementCommand} from '../../src/lib/pilotage/objectiveMeasurementCommand.ts';

const objectiveId='22222222-2222-4222-8222-222222222222';
const measurementId='11111111-1111-4111-8111-111111111111';

function loadScopeContract(){
 const source=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports:Record<string,unknown>={};
 const modules:Record<string,unknown>={
  '@tanstack/react-query':{}, '@/components/golden/GoldenTable':{}, '@/components/p6/P6DataTable':{},
  '@/components/p6/P6ExportPolicy':{}, '@/components/p6/P6Primitives':{}, '@/components/p6/P6DateInput':{},
  '@/components/golden/GoldenPage':{}, '@/components/p6/p6SelectorLanguage':{}, '@/lib/p6-ui/formatters':{},
  '@/lib/pilotage/objectiveMeasurementHistory':{objectiveMeasurementParameter:'pilotage_measurement'},
  '@/lib/pilotage/objectiveMeasurementCommand':{}, '@/lib/pilotage/authorization':{},
  '@/lib/pilotage/objectiveMeasurementSources':{}, 'next/link':{}, react:{}, 'react/jsx-runtime':{},
 };
 new Function('require','exports',compiled)((key:string)=>modules[key]??{},exports);
 return exports as {
  objectiveMeasurementSubmissionScope:(location:{pathname:string;search:string},organization:string,objectiveId:string)=>unknown;
  objectiveMeasurementSubmissionScopeIsCurrent:(scope:unknown,location:{pathname:string;search:string},organization:string,objectiveId:string)=>boolean;
  objectiveMeasurementHistoryScope:(location:{pathname:string;search:string},organization:string,objectiveId:string,projectId?:string)=>unknown;
  objectiveMeasurementHistoryScopeIsCurrent:(scope:unknown,location:{pathname:string;search:string},organization:string,objectiveId:string,projectId?:string)=>boolean;
  objectiveMeasurementExportAllowed:(authority:{canExport?:unknown}|null,scope:unknown,location:{pathname:string;search:string},organization:string,objectiveId:string,projectId?:string)=>boolean;
 };
}

test('the atomic receipt reopens the exact dated measurement without losing report or register context',async()=>{
 const receipt=await requestObjectiveMeasurementCommand('asteria',objectiveId,{
  requestId:measurementId,measuredOn:'2026-11-14',measuredValue:42,confidencePercent:80,
  sourceReference:'FIN-ATLAS-2026-11',comment:null,
 },async()=>Response.json({ok:true,id:measurementId,objectiveId,date:'2026-11-14'}));
 assert.equal(receipt.ok,true);
 if(!receipt.ok)return;

 const before=new URLSearchParams('pilotage_objective='+objectiveId+'&pilotage_report=33333333-3333-4333-8333-333333333333&pilotage_origin=report&pilotage_year=2026&pilotage_end=2026-12-31&pilotage_search=Atlas');
 const after=new URLSearchParams(mergeWorkspaceQuery(before,pilotageRegisterWorkspaceDefaults,{pilotage_measurement:receipt.id}));
 assert.equal(after.get('pilotage_measurement'),measurementId);
 for(const key of ['pilotage_objective','pilotage_report','pilotage_origin','pilotage_year','pilotage_end','pilotage_search']){
  assert.equal(after.get(key),before.get(key));
 }
});

test('the active form selects only the server-validated receipt after refreshing objective sources',()=>{
 const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');

 assert.match(history,/onRecordedMeasurement\?: \(measurementId: string\) => void/);
 assert.match(history,/const confirmed=await readConfirmedMeasurement\(command\);[\s\S]*return command/);
 assert.ok(history.indexOf('const confirmed=await readConfirmedMeasurement(command)')<history.indexOf('completeRecordedMeasurement(command.requestId)'));
 assert.match(history,/objectiveMeasurementHistoryScope\(window\.location,orgId,objectiveId,projectId\)/);
 assert.match(history,/if\(!await completeRecordedMeasurement\(command\.requestId\)\)setPendingConfirmation\(command\)/);
 assert.ok(history.indexOf('Promise.all([history.refetch()')<history.indexOf('onRecordedMeasurement?.(measurementId)'));
 assert.match(history,/queryClient\.invalidateQueries\(\{queryKey:\['pilotage-v13',orgId\]\}\)/);
 assert.match(page,/onRecordedMeasurement=\{pilotage_measurement=>setWorkspace\(\{pilotage_measurement\}\)\}/);
 assert.doesNotMatch(history.slice(history.indexOf('completeRecordedMeasurement='),history.indexOf('const record=useMutation')),/draft\.(?:date|value|confidence|reference)|crypto\.randomUUID/);
});

test('concurrent navigation prevents stale auto-selection while unrelated filters remain safe',()=>{
 const {objectiveMeasurementSubmissionScope:scope,objectiveMeasurementSubmissionScopeIsCurrent:isCurrent}=loadScopeContract();
 const start={pathname:'/asteria/pilotage/objectifs',search:`?pilotage_objective=${objectiveId}&pilotage_measurement=&pilotage_year=2026`};
 const captured=scope(start,'asteria',objectiveId);
 assert.ok(captured);
 assert.equal(isCurrent(captured,{...start,search:`?pilotage_objective=${objectiveId}&pilotage_measurement=&pilotage_year=2027&pilotage_search=Atlas`},'asteria',objectiveId),true);
 assert.equal(isCurrent(captured,{pathname:'/nexa/pilotage/objectifs',search:start.search},'nexa',objectiveId),false);
 assert.equal(isCurrent(captured,{...start,search:'?pilotage_year=2026'},'asteria',objectiveId),false);
 assert.equal(isCurrent(captured,{...start,search:'?pilotage_objective=33333333-3333-4333-8333-333333333333'},'asteria',objectiveId),false);
 assert.equal(isCurrent(captured,{...start,search:`?pilotage_objective=${objectiveId}&pilotage_measurement=44444444-4444-4444-8444-444444444444`},'asteria',objectiveId),false);
 assert.equal(scope({...start,search:`?pilotage_objective=${objectiveId}&pilotage_objective=${objectiveId}`} ,'asteria',objectiveId),null);
});

test('fresh history artifacts refuse a changed tenant, route, objective, project or measurement selection',()=>{
 const {objectiveMeasurementHistoryScope:scope,objectiveMeasurementHistoryScopeIsCurrent:isCurrent,objectiveMeasurementExportAllowed:exportAllowed}=loadScopeContract();
 const start={pathname:'/asteria/pilotage/objectifs',search:`?pilotage_objective=${objectiveId}&pilotage_project=33333333-3333-4333-8333-333333333333&pilotage_measurement=${measurementId}&pilotage_year=2026`};
 const captured=scope(start,'asteria',objectiveId,'33333333-3333-4333-8333-333333333333');
 assert.ok(captured);
 assert.equal(isCurrent(captured,{...start,search:start.search+'&pilotage_search=Atlas'},'asteria',objectiveId,'33333333-3333-4333-8333-333333333333'),true);
 assert.equal(isCurrent(captured,{...start,pathname:'/nexa/pilotage/objectifs'},'nexa',objectiveId,'33333333-3333-4333-8333-333333333333'),false);
 assert.equal(isCurrent(captured,{...start,search:`?pilotage_objective=${objectiveId}&pilotage_project=44444444-4444-4444-8444-444444444444&pilotage_measurement=${measurementId}`},'asteria',objectiveId,'44444444-4444-4444-8444-444444444444'),false);
 assert.equal(isCurrent(captured,{...start,search:`?pilotage_objective=${objectiveId}&pilotage_project=33333333-3333-4333-8333-333333333333&pilotage_measurement=44444444-4444-4444-8444-444444444444`},'asteria',objectiveId,'33333333-3333-4333-8333-333333333333'),false);
 assert.equal(exportAllowed({canExport:true},captured,start,'asteria',objectiveId,'33333333-3333-4333-8333-333333333333'),true);
 assert.equal(exportAllowed({canExport:false},captured,start,'asteria',objectiveId,'33333333-3333-4333-8333-333333333333'),false);
 assert.equal(exportAllowed({canExport:true},captured,{...start,pathname:'/nexa/pilotage/objectifs'},'nexa',objectiveId,'33333333-3333-4333-8333-333333333333'),false);
 assert.equal(scope({...start,search:start.search+'&pilotage_project=33333333-3333-4333-8333-333333333333'},'asteria',objectiveId,'33333333-3333-4333-8333-333333333333'),null);
});

test('an invalid command receipt cannot become a selected measurement',async()=>{
 const result=await requestObjectiveMeasurementCommand('asteria',objectiveId,{
  requestId:measurementId,measuredOn:'2026-11-14',measuredValue:42,confidencePercent:80,
  sourceReference:'FIN-ATLAS-2026-11',comment:null,
 },async()=>Response.json({ok:true,id:'44444444-4444-4444-8444-444444444444',objectiveId,date:'2026-11-14'}));
 assert.deepEqual(result,{ok:false,status:503,error:'PILOTAGE_MEASUREMENT_UNAVAILABLE'});
});
